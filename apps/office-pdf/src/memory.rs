//! Keeping glibc's malloc from holding on to memory the conversions freed.
//!
//! A slide deck allocates around 100 MB while it renders (two ~16 MB rasters per slide). By
//! default glibc keeps freed memory in its per-thread arenas: after a burst of conversions the
//! process held 270–370 MiB it no longer used. Two changes bring that to about 60 MiB at the same
//! throughput (measured with 8 parallel requests on 4 CPUs):
//!
//! - [`configure`] fixes malloc's thresholds. By default glibc raises its mmap threshold after the
//!   first large free, so the rasters end up in the arenas, and the tops of the per-thread arenas
//!   are only returned past a threshold that rises with them. A fixed 32 MiB mmap threshold keeps
//!   the rasters in the arenas (mmap for each one costs a third of the slide throughput), and a
//!   16 MiB trim threshold returns arena tops above that as they are freed.
//! - [`release`] runs `malloc_trim` once the server has been idle for a moment, returning the
//!   free memory inside the arenas.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

/// Fixed malloc thresholds, unless the environment sets its own (`MALLOC_MMAP_THRESHOLD_`,
/// `MALLOC_TRIM_THRESHOLD_`). Call it first thing in `main`.
pub fn configure() {
  #[cfg(all(target_os = "linux", target_env = "gnu"))]
  {
    const MMAP_THRESHOLD: libc::c_int = 32 << 20;
    const TRIM_THRESHOLD: libc::c_int = 16 << 20;
    if std::env::var_os("MALLOC_MMAP_THRESHOLD_").is_none() && std::env::var_os("MALLOC_TRIM_THRESHOLD_").is_none() {
      // SAFETY: mallopt only changes the allocator's tuning parameters; it is thread-safe.
      unsafe {
        libc::mallopt(libc::M_MMAP_THRESHOLD, MMAP_THRESHOLD);
        libc::mallopt(libc::M_TRIM_THRESHOLD, TRIM_THRESHOLD);
      }
    }
  }
}

/// How long the server must be idle before [`release`] runs: long enough that a burst of fast
/// conversions never trims between its requests.
const IDLE_BEFORE_RELEASE: Duration = Duration::from_secs(1);

/// Jobs started so far; [`release_when_idle`] checks that none started while it waited.
static JOBS_STARTED: AtomicU64 = AtomicU64::new(0);

/// Note that a job starts.
pub fn job_started() {
  JOBS_STARTED.fetch_add(1, Ordering::Relaxed);
}

/// Call when the last running job finished (`idle` tells whether that is still so): runs
/// [`release`] on a blocking thread if no job starts within [`IDLE_BEFORE_RELEASE`]. Needs a Tokio
/// runtime (blocking threads have one).
pub fn release_when_idle(idle: impl Fn() -> bool + Send + 'static) {
  let started = JOBS_STARTED.load(Ordering::Relaxed);
  tokio::spawn(async move {
    tokio::time::sleep(IDLE_BEFORE_RELEASE).await;
    if JOBS_STARTED.load(Ordering::Relaxed) == started && idle() {
      tokio::task::spawn_blocking(release);
    }
  });
}

/// Return the free memory of all malloc arenas to the OS. Blocks for a few milliseconds; call it
/// from a blocking thread. A no-op where the allocator isn't glibc's.
fn release() {
  #[cfg(all(target_os = "linux", target_env = "gnu"))]
  // SAFETY: malloc_trim only walks the allocator's own free lists; it is thread-safe and touches
  // no memory owned by Rust.
  unsafe {
    libc::malloc_trim(0);
  }
}
