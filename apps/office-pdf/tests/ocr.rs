//! OCR tests: `/v1/image-to-text` with the tesseract image's test images
//! (apps/tesseract/src/test/assets) and `/v1/pdf-ocr-to-text` with a scanned PDF.
//!
//! They need the models: run `scripts/fetch-ocr-models.sh` first (or set `OCR_MODEL_DIR`).
//! Without them the recognition tests are skipped.

mod common;

use std::path::PathBuf;

use axum::http::StatusCode;
use common::*;
use office_pdf::Config;
use office_pdf::ocr::MODEL_FILES;

const EXPECTED: &str = "Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry's standard dummy text ever since the 1500s, when an unknown printer took a galley of type and scrambled it to make a type specimen book. It has survived not only five centuries, but also the leap into electronic typesetting, remaining essentially unchanged. It was popularised in the 1960s with the release of Letraset sheets containing Lorem Ipsum passages, and more recently with desktop publishing software like Aldus PageMaker including versions of Lorem Ipsum.";

fn model_dir() -> PathBuf {
  std::env::var_os("OCR_MODEL_DIR")
    .map(PathBuf::from)
    .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("models"))
}

/// An app with the models, or `None` (and a note) when they haven't been downloaded.
fn ocr_app() -> Option<TestApp> {
  let dir = model_dir();
  if MODEL_FILES.iter().any(|f| !dir.join(f).is_file()) {
    eprintln!(
      "skipped: no OCR models in {} (run scripts/fetch-ocr-models.sh)",
      dir.display()
    );
    return None;
  }
  Some(TestApp::with(Config {
    ocr_model_dir: dir,
    ..Config::default()
  }))
}

fn image(ext: &str) -> Vec<u8> {
  let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(format!("../tesseract/src/test/assets/dummy_image.{ext}"));
  std::fs::read(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()))
}

/// Words in order, ignoring line breaks and spacing.
fn words(text: &str) -> Vec<String> {
  text.split_whitespace().map(str::to_string).collect()
}

/// Share of the expected words found at their place: OCR is allowed a few misreadings.
fn accuracy(text: &str) -> f64 {
  let got = words(text);
  let want = words(EXPECTED);
  let same = want.iter().zip(&got).filter(|(a, b)| a == b).count();
  same as f64 / want.len() as f64
}

#[tokio::test]
async fn reads_every_image_type() {
  let Some(app) = ocr_app() else { return };
  for ext in ["png", "jpg", "webp", "tiff", "gif"] {
    // The tesseract image's clients send this content type; it must not matter.
    let r = app
      .post_typed("/v1/image-to-text", "application/x-www-form-urlencoded", image(ext))
      .await;
    assert_eq!(r.status, StatusCode::OK, "{ext}: {}", r.text());
    assert_eq!(r.content_type.as_deref(), Some("text/plain; charset=utf-8"));
    let text = r.text();
    assert!(accuracy(&text) > 0.9, "{ext}: {text}");
  }
}

#[tokio::test]
async fn answers_lines_with_boxes_as_json() {
  let Some(app) = ocr_app() else { return };
  let r = app.post("/v1/image-to-text?format=json", image("png")).await;
  assert_eq!(r.status, StatusCode::OK, "{}", r.text());
  let lines = r.json()["lines"].as_array().unwrap().clone();
  assert!(lines.len() >= 4, "{lines:?}");
  let first = &lines[0];
  assert!(first["text"].as_str().unwrap().starts_with("Lorem"), "{first}");
  assert!(first["confidence"].as_f64().unwrap() > 0.5);
  for key in ["left", "top", "width", "height"] {
    assert!(first["bbox"][key].is_number(), "{key}");
  }
  // Reading order: top to bottom.
  let tops: Vec<i64> = lines.iter().map(|l| l["bbox"]["top"].as_i64().unwrap()).collect();
  assert!(tops.windows(2).all(|w| w[0] <= w[1] + 5), "{tops:?}");
}

#[tokio::test]
async fn min_confidence_one_drops_everything() {
  let Some(app) = ocr_app() else { return };
  let r = app.post("/v1/image-to-text?minConfidence=1", image("png")).await;
  assert_eq!(r.status, StatusCode::OK);
  assert!(r.text().trim().len() < 20, "{}", r.text());
}

#[tokio::test]
async fn reads_a_scanned_pdf() {
  let Some(app) = ocr_app() else { return };
  let pdf = asset("scanned.pdf");
  // The PDF has no text of its own.
  let plain = app.post("/v1/pdf-to-text", pdf.clone()).await;
  assert!(!plain.text().contains("Lorem"), "{}", plain.text());

  let r = app.post("/v1/pdf-ocr-to-text", pdf.clone()).await;
  assert_eq!(r.status, StatusCode::OK, "{}", r.text());
  let text = r.text();
  assert!(text.ends_with('\u{c}'), "pages end with a form feed");
  assert!(accuracy(&text) > 0.9, "{text}");

  let r = app.post("/v1/pdf-ocr-to-text?format=json&pages=1&dpi=150", pdf).await;
  assert_eq!(r.status, StatusCode::OK, "{}", r.text());
  let doc = r.json();
  let pages = doc["pages"].as_array().unwrap();
  assert_eq!(pages.len(), 1);
  assert_eq!(pages[0]["page"], 1);
  assert!(pages[0]["width"].as_u64().unwrap() > 0);
  assert!(!pages[0]["lines"].as_array().unwrap().is_empty());
}

#[tokio::test]
async fn rejects_bad_input() {
  let app = TestApp::with(Config {
    ocr_model_dir: model_dir(),
    ..Config::default()
  });
  let r = app.post("/v1/image-to-text", Vec::new()).await;
  assert_eq!(r.status, StatusCode::BAD_REQUEST);
  let r = app.post("/v1/image-to-text?minConfidence=2", image("png")).await;
  assert_eq!(r.status, StatusCode::BAD_REQUEST);
  assert!(r.error().contains("minConfidence"));
  let r = app.post("/v1/image-to-text?format=xml", image("png")).await;
  assert_eq!(r.status, StatusCode::BAD_REQUEST);
  let r = app.post("/v1/pdf-ocr-to-text?dpi=10", asset("scanned.pdf")).await;
  assert_eq!(r.status, StatusCode::BAD_REQUEST);
  let r = app.post("/v1/pdf-ocr-to-text?pages=9", asset("scanned.pdf")).await;
  assert_eq!(r.status, StatusCode::BAD_REQUEST, "{}", r.text());
  let r = app.post("/v1/pdf-ocr-to-text", b"not a pdf".to_vec()).await;
  assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn rejects_what_is_not_an_image() {
  let Some(app) = ocr_app() else { return };
  let r = app.post("/v1/image-to-text", b"definitely not an image".to_vec()).await;
  assert_eq!(r.status, StatusCode::BAD_REQUEST);
  assert!(r.error().contains("not a readable image"), "{}", r.error());
}

#[tokio::test]
async fn without_models_ocr_is_unavailable() {
  let app = TestApp::with(Config {
    ocr_model_dir: "/nonexistent".into(),
    ..Config::default()
  });
  let r = app.post("/v1/image-to-text", image("png")).await;
  assert_eq!(r.status, StatusCode::SERVICE_UNAVAILABLE);
  assert!(r.error().contains("OCR_MODEL_DIR"), "{}", r.error());
  let r = app.post("/v1/pdf-ocr-to-text", asset("scanned.pdf")).await;
  assert_eq!(r.status, StatusCode::SERVICE_UNAVAILABLE);
}
