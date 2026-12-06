//! OCR endpoints: the tesseract image's `/image-to-text`, plus OCR of scanned PDFs
//! (`/pdf-ocr-to-text`). Both answer plain text, or with `format=json` every line with its
//! confidence and bounding box.

use axum::Json;
use axum::body::Bytes;
use axum::extract::State;
use axum::extract::rejection::BytesRejection;
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum_extra::extract::{Query, QueryRejection};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::pdf::{Rejected, page_list, password, pdf_body, query, unwrap_or_respond};
use super::run::{self, Failure, run_task};
use crate::AppState;
use crate::ocr::{self, Line, OcrError};
use crate::pdf::{PdfError, render};
use crate::routes::error::{ErrorBody, error};

/// Response format.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum Format {
  /// Plain text, one line per text row (default).
  #[default]
  Text,
  /// JSON with each line's text, confidence and bounding box.
  Json,
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[into_params(parameter_in = Query)]
pub struct ImageOcrQuery {
  /// `text` (default) or `json`.
  pub format: Option<Format>,
  /// Drop lines recognized with less confidence (0-1, default 0.5).
  #[param(minimum = 0, maximum = 1)]
  pub min_confidence: Option<f32>,
  #[param(minimum = 1)]
  pub timeout_ms: Option<u64>,
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[into_params(parameter_in = Query)]
pub struct PdfOcrQuery {
  /// Pages to read (`1-3`, `2,5`, `4-`); default all.
  #[param(example = "1-2")]
  pub pages: Option<String>,
  /// Resolution the pages are rendered at for OCR (50-600, default 200).
  #[param(minimum = 50, maximum = 600)]
  pub dpi: Option<f32>,
  /// `text` (default) or `json`.
  pub format: Option<Format>,
  /// Drop lines recognized with less confidence (0-1, default 0.5).
  #[param(minimum = 0, maximum = 1)]
  pub min_confidence: Option<f32>,
  #[param(minimum = 1)]
  pub timeout_ms: Option<u64>,
}

/// The lines of an image.
#[derive(Debug, Serialize, ToSchema)]
pub struct ImageOcr {
  pub lines: Vec<Line>,
}

/// The lines of each page, in pixels of the page rendered at `dpi`.
#[derive(Debug, Serialize, ToSchema)]
pub struct PdfOcr {
  pub pages: Vec<PageOcr>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PageOcr {
  /// 1-based page number.
  pub page: u32,
  pub width: u32,
  pub height: u32,
  pub lines: Vec<Line>,
}

#[derive(Debug, thiserror::Error)]
enum OcrJobError {
  #[error("{0}")]
  Pdf(#[from] PdfError),
  #[error("{0}")]
  Ocr(#[from] OcrError),
  #[error("not a readable image: {0}")]
  Image(String),
}

impl Failure for OcrJobError {
  fn status(&self) -> StatusCode {
    match self {
      OcrJobError::Pdf(e) => e.status(),
      OcrJobError::Ocr(OcrError::Unavailable(_)) => StatusCode::SERVICE_UNAVAILABLE,
      OcrJobError::Ocr(OcrError::Failed(_)) => StatusCode::INTERNAL_SERVER_ERROR,
      OcrJobError::Image(_) => StatusCode::BAD_REQUEST,
    }
  }
}

/// Run OCR work as a tracked job (`/v1/processes`); errors become responses.
async fn job<T, F>(
  state: &AppState,
  command: &str,
  args: Vec<String>,
  timeout_ms: Option<u64>,
  work: F,
) -> Result<T, Rejected>
where
  T: Send + 'static,
  F: FnOnce() -> Result<T, OcrJobError> + Send + 'static,
{
  let timeout = run::timeout(timeout_ms).map_err(|e| Box::new(error(StatusCode::BAD_REQUEST, &e)))?;
  run_task(state, command, args, timeout, work)
    .await
    .map_err(|e| Box::new(error(e.status(), &e.to_string())))
}

fn min_confidence(value: Option<f32>) -> Result<f32, Rejected> {
  match value {
    None => Ok(ocr::DEFAULT_MIN_CONFIDENCE),
    Some(v) if (0.0..=1.0).contains(&v) => Ok(v),
    Some(_) => Err(Box::new(error(StatusCode::BAD_REQUEST, "minConfidence must be 0-1"))),
  }
}

fn text(text: String) -> Response {
  ([(header::CONTENT_TYPE, "text/plain; charset=utf-8")], text).into_response()
}

/// Recognize the text of an image (tesseract image `/image-to-text`).
///
/// The body is the image itself (PNG, JPEG, WebP, TIFF, GIF); its content type is not
/// checked. The models load on the first OCR request.
#[utoipa::path(
    post, path = "/image-to-text", tag = "ocr", operation_id = "imageToText",
    params(ImageOcrQuery),
    request_body(content(("image/png"), ("image/jpeg"), ("image/webp"), ("image/tiff"), ("image/gif")), description = "The image"),
    responses(
        (status = 200, description = "The text (`format=text`), or the lines with their boxes (`format=json`)",
            content((String = "text/plain"), (ImageOcr = "application/json"))),
        (status = 400, description = "Invalid parameters, empty body or not an image", body = ErrorBody),
        (status = 503, description = "The OCR models are missing", body = ErrorBody),
    ),
)]
pub async fn image_to_text(
  State(state): State<AppState>,
  q: Result<Query<ImageOcrQuery>, QueryRejection>,
  body: Result<Bytes, BytesRejection>,
) -> Response {
  let q = unwrap_or_respond!(query(q));
  let body = unwrap_or_respond!(pdf_body(body));
  let min = unwrap_or_respond!(min_confidence(q.min_confidence));
  let engine = state.ocr.clone();
  let lines = unwrap_or_respond!(
    job(&state, "ocr", vec!["image".into()], q.timeout_ms, move || {
      let image = image::load_from_memory(&body).map_err(|e| OcrJobError::Image(e.to_string()))?;
      Ok(engine.recognize(&image, min)?)
    })
    .await
  );
  match q.format.unwrap_or_default() {
    Format::Text => text(ocr::to_text(&lines)),
    Format::Json => Json(ImageOcr { lines }).into_response(),
  }
}

/// Recognize the text of a scanned PDF: each page is rendered at `dpi` and read with OCR.
///
/// Pages are separated by a form feed (`\f`), like `/pdf-to-text`. Text that is already in the
/// PDF is not used; for born-digital PDFs `/pdf-to-text` is faster and exact.
#[utoipa::path(
    post, path = "/pdf-ocr-to-text", tag = "ocr", operation_id = "pdfOcrToText",
    params(PdfOcrQuery, ("X-Document-Password" = Option<String>, Header, description = "Password of an encrypted PDF")),
    request_body(content(("application/pdf")), description = "The PDF"),
    responses(
        (status = 200, description = "The text (`format=text`), or each page's lines with their boxes (`format=json`)",
            content((String = "text/plain"), (PdfOcr = "application/json"))),
        (status = 400, description = "Invalid parameters, empty body or page out of range", body = ErrorBody),
        (status = 401, description = "Password missing or wrong", body = ErrorBody),
        (status = 422, description = "Not a readable PDF", body = ErrorBody),
        (status = 503, description = "The OCR models are missing", body = ErrorBody),
    ),
)]
pub async fn pdf_ocr_to_text(
  State(state): State<AppState>,
  q: Result<Query<PdfOcrQuery>, QueryRejection>,
  headers: HeaderMap,
  body: Result<Bytes, BytesRejection>,
) -> Response {
  let q = unwrap_or_respond!(query(q));
  let body = unwrap_or_respond!(pdf_body(body));
  let min = unwrap_or_respond!(min_confidence(q.min_confidence));
  let dpi = q.dpi.unwrap_or(200.0);
  if !(50.0..=600.0).contains(&dpi) {
    return error(StatusCode::BAD_REQUEST, "dpi must be 50-600");
  }
  let password = password(&headers);
  let engine = state.ocr.clone();
  let mut args = vec!["pdf".into(), "-r".into(), dpi.to_string()];
  if let Some(pages) = &q.pages {
    args.extend(["-pages".into(), pages.clone()]);
  }
  let range = q.pages.clone();
  let pages = unwrap_or_respond!(
    job(&state, "ocr", args, q.timeout_ms, move || {
      let numbers = page_list(Some(range.as_deref().unwrap_or("1-")), &body, password.as_deref())?;
      render::rasterize(&body, password.as_deref(), &numbers, dpi, |page, image| {
        let (width, height) = image.dimensions();
        let lines = engine.recognize(&image::DynamicImage::ImageRgba8(image), min)?;
        Ok::<_, OcrJobError>(PageOcr {
          page,
          width,
          height,
          lines,
        })
      })
    })
    .await
  );
  match q.format.unwrap_or_default() {
    Format::Text => text(
      pages
        .iter()
        .map(|p| format!("{}\u{c}", ocr::to_text(&p.lines)))
        .collect(),
    ),
    Format::Json => Json(PdfOcr { pages }).into_response(),
  }
}
