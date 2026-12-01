//! Presentations with DeckCraft.

use deckcraft_engine::cmd::file;
use deckcraft_engine::model::Presentation;
use deckcraft_engine::pdf::{self, PdfOptions};

use super::filters::parse_page_range;
use super::{ConvertError, Output};

/// `page_range` (`PageRange`, PDF only) selects the pages to render; each slide is rendered as an
/// image, so leaving out the others saves most of the work.
pub fn convert(name: &str, bytes: &[u8], output: Output, page_range: Option<&str>) -> Result<Vec<u8>, ConvertError> {
  let presentation = file::open_presentation(name, bytes).map_err(|e| {
    let message = e.to_string();
    if message.contains("password-protected") {
      ConvertError::PasswordUnsupported(message)
    } else {
      ConvertError::Read(message)
    }
  })?;
  match output {
    Output::Pdf => {
      let options = PdfOptions {
        slides: page_range
          .map(|range| selected_slides(&presentation, range))
          .transpose()?,
        ..PdfOptions::default()
      };
      pdf::export(&presentation, &options).map_err(|e| ConvertError::Write(e.to_string()))
    }
    Output::Image { page } => {
      let count = presentation.slides.len();
      let index = (page as usize)
        .checked_sub(1)
        .filter(|i| *i < count)
        .ok_or_else(|| ConvertError::InvalidOption(format!("no slide {page}, the presentation has {count}")))?;
      let (png, _, _) = file::render_png(&presentation, index, 2.0, false);
      Ok(png)
    }
  }
}

/// The slides (0-based) that `range` selects. Pages count the slides the PDF shows: hidden slides
/// are skipped, as in the export without a range.
fn selected_slides(presentation: &Presentation, range: &str) -> Result<Vec<usize>, ConvertError> {
  let visible: Vec<usize> = (0..presentation.slides.len())
    .filter(|&i| !presentation.slides[i].hidden)
    .collect();
  let pages = parse_page_range(range, u32::try_from(visible.len()).unwrap_or(u32::MAX))?;
  Ok(pages.into_iter().map(|page| visible[page as usize - 1]).collect())
}

#[cfg(test)]
mod tests {
  use super::*;

  fn deck() -> Presentation {
    file::open_presentation("dummy.pptx", include_bytes!("../../tests/assets/dummy.pptx")).unwrap()
  }

  #[test]
  fn pages_are_visible_slides() {
    let mut deck = deck();
    assert!(deck.slides.len() >= 5);
    std::sync::Arc::make_mut(&mut deck.slides[1]).hidden = true;
    // Page 2 is the third slide: the second is hidden.
    assert_eq!(selected_slides(&deck, "1-3").unwrap(), vec![0, 2, 3]);
    assert_eq!(selected_slides(&deck, "4,2").unwrap(), vec![2, 4]);
  }

  #[test]
  fn a_range_past_the_last_page_selects_nothing() {
    let deck = deck();
    let past = format!("{}-", deck.slides.len() + 1);
    assert!(matches!(
      selected_slides(&deck, &past),
      Err(ConvertError::InvalidOption(_))
    ));
  }

  #[test]
  fn renders_only_the_selected_slides() {
    let bytes = include_bytes!("../../tests/assets/dummy.pptx");
    let pdf = convert("dummy.pptx", bytes, Output::Pdf, Some("2,4-5")).unwrap();
    let doc = lopdf::Document::load_mem(&pdf).unwrap();
    assert_eq!(doc.get_pages().len(), 3);
  }
}
