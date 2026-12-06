//! OCR (what the tesseract image does): PaddleOCR PP-OCRv6 models run on the CPU with ocr-rs
//! (MNN runtime). The models are loaded on the first request, so a server that never does OCR
//! neither pays the memory nor needs the model files.

use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock};

use image::DynamicImage;
use ocr_rs::{OcrEngine, OcrEngineConfig};
use serde::Serialize;
use utoipa::ToSchema;

/// Detection model, recognition model and character set in `OCR_MODEL_DIR`.
pub const MODEL_FILES: [&str; 3] = [
  "PP-OCRv6_small_det.mnn",
  "PP-OCRv6_small_rec.mnn",
  "ppocr_keys_v6_small.txt",
];

/// Default `minConfidence`: lines the recognizer is less sure about are dropped.
pub const DEFAULT_MIN_CONFIDENCE: f32 = 0.5;

#[derive(Debug, thiserror::Error)]
pub enum OcrError {
  #[error("OCR is not available: {0}")]
  Unavailable(String),
  #[error("OCR failed: {0}")]
  Failed(String),
}

/// One recognized text line.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct Line {
  /// The text.
  #[schema(example = "Lorem Ipsum is simply dummy text")]
  pub text: String,
  /// Recognition confidence, 0-1.
  #[schema(example = 0.98)]
  pub confidence: f32,
  /// Where the line is, in pixels of the (rendered) image.
  pub bbox: BBox,
}

/// An axis-aligned box in pixels, origin top left.
#[derive(Debug, Clone, Copy, Serialize, ToSchema)]
pub struct BBox {
  pub left: i32,
  pub top: i32,
  pub width: u32,
  pub height: u32,
}

/// The OCR engine, loaded once on first use and shared by all requests.
pub struct Ocr {
  model_dir: PathBuf,
  threads: usize,
  engine: OnceLock<Result<Arc<OcrEngine>, String>>,
}

impl Ocr {
  pub fn new(model_dir: PathBuf, threads: usize) -> Self {
    Self {
      model_dir,
      threads: threads.max(1),
      engine: OnceLock::new(),
    }
  }

  fn engine(&self) -> Result<Arc<OcrEngine>, OcrError> {
    self
      .engine
      .get_or_init(|| {
        let started = std::time::Instant::now();
        let engine = load(&self.model_dir, self.threads).map(Arc::new);
        match &engine {
          Ok(_) => tracing::info!(elapsed_ms = started.elapsed().as_millis() as u64, "OCR models loaded"),
          Err(e) => tracing::error!(error = %e, "OCR models not loaded"),
        }
        engine
      })
      .clone()
      .map_err(OcrError::Unavailable)
  }

  /// The lines of `image` in reading order, without those below `min_confidence`.
  pub fn recognize(&self, image: &DynamicImage, min_confidence: f32) -> Result<Vec<Line>, OcrError> {
    let results = self
      .engine()?
      .recognize(image)
      .map_err(|e| OcrError::Failed(e.to_string()))?;
    let lines = results
      .into_iter()
      .filter(|r| r.confidence >= min_confidence && !r.text.trim().is_empty())
      .map(|r| Line {
        text: r.text.trim().to_string(),
        confidence: r.confidence,
        bbox: BBox {
          left: r.bbox.rect.left(),
          top: r.bbox.rect.top(),
          width: r.bbox.rect.width(),
          height: r.bbox.rect.height(),
        },
      })
      .collect();
    Ok(reading_order(lines))
  }
}

fn load(dir: &Path, threads: usize) -> Result<OcrEngine, String> {
  let [det, rec, keys] = MODEL_FILES.map(|name| dir.join(name));
  for file in [&det, &rec, &keys] {
    if !file.is_file() {
      return Err(format!("model file {} is missing (set OCR_MODEL_DIR)", file.display()));
    }
  }
  let config = OcrEngineConfig::new()
    .with_threads(i32::try_from(threads).unwrap_or(i32::MAX))
    // Filtered per request (`minConfidence`) instead.
    .with_min_result_confidence(0.0);
  OcrEngine::new(det, rec, keys, Some(config)).map_err(|e| e.to_string())
}

/// Sort lines top to bottom, and boxes on the same row (vertically overlapping by at least half
/// the smaller height) left to right.
fn reading_order(mut lines: Vec<Line>) -> Vec<Line> {
  lines.sort_by_key(|l| (l.bbox.top, l.bbox.left));
  let mut rows: Vec<Vec<Line>> = Vec::new();
  for line in lines {
    match rows.last_mut() {
      Some(row) if same_row(&row[0].bbox, &line.bbox) => row.push(line),
      _ => rows.push(vec![line]),
    }
  }
  rows
    .into_iter()
    .flat_map(|mut row| {
      row.sort_by_key(|l| l.bbox.left);
      row
    })
    .collect()
}

fn same_row(a: &BBox, b: &BBox) -> bool {
  let bottom = |r: &BBox| r.top + r.height as i32;
  let overlap = bottom(a).min(bottom(b)) - a.top.max(b.top);
  overlap * 2 >= a.height.min(b.height) as i32
}

/// The text: one line per row, boxes on the same row joined with a space.
pub fn to_text(lines: &[Line]) -> String {
  let mut out = String::new();
  let mut previous: Option<&BBox> = None;
  for line in lines {
    if let Some(prev) = previous {
      out.push(if same_row(prev, &line.bbox) { ' ' } else { '\n' });
    }
    out.push_str(&line.text);
    previous = Some(&line.bbox);
  }
  if !out.is_empty() {
    out.push('\n');
  }
  out
}

#[cfg(test)]
mod tests {
  use super::*;

  fn line(text: &str, left: i32, top: i32, height: u32) -> Line {
    Line {
      text: text.into(),
      confidence: 1.0,
      bbox: BBox {
        left,
        top,
        width: 50,
        height,
      },
    }
  }

  #[test]
  fn orders_rows_then_columns() {
    let lines = reading_order(vec![
      line("second", 10, 100, 20),
      line("right", 200, 12, 20),
      line("left", 10, 10, 20),
    ]);
    let texts: Vec<_> = lines.iter().map(|l| l.text.as_str()).collect();
    assert_eq!(texts, ["left", "right", "second"]);
    assert_eq!(to_text(&lines), "left right\nsecond\n");
  }

  #[test]
  fn empty_text() {
    assert_eq!(to_text(&[]), "");
  }

  #[test]
  fn missing_models_are_unavailable() {
    let ocr = Ocr::new("/nonexistent".into(), 1);
    let err = ocr.recognize(&DynamicImage::new_rgb8(10, 10), 0.5).unwrap_err();
    assert!(matches!(err, OcrError::Unavailable(_)), "{err}");
  }
}
