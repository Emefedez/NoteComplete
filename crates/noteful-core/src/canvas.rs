use crate::{Editor, Error, Result};

pub const GROW_MARGIN: f64 = 300.;
pub const GROW_STEP: f64 = 800.;
impl Editor {
    pub fn is_canvas(&self) -> bool {
        self.canvas
    }
    pub fn set_canvas(&mut self, on: bool) -> Result<()> {
        if on && self.page_order().is_empty() {
            return Err(Error::new(0, "A canvas needs a page"));
        }
        self.canvas = on;
        Ok(())
    }
    pub fn canvas_growth(&self, slot: usize, bounds: [f64; 4]) -> Result<Option<[f64; 2]>> {
        if !self.canvas {
            return Ok(None);
        }
        let size = self.page_geometry(slot)?.0;
        let need = |edge: f64, size: f64| {
            if edge + GROW_MARGIN <= size {
                size
            } else {
                size + ((edge + GROW_MARGIN - size) / GROW_STEP).ceil() * GROW_STEP
            }
        };
        let next = [
            need(bounds[0] + bounds[2], size[0]),
            need(bounds[1] + bounds[3], size[1]),
        ];
        Ok((next != size).then_some(next))
    }
    pub fn grow_canvas_for(&mut self, slot: usize, bounds: [f64; 4]) -> Result<bool> {
        let Some(size) = self.canvas_growth(slot, bounds)? else {
            return Ok(false);
        };
        self.resize_page(slot, size, None)?;
        Ok(true)
    }
}
