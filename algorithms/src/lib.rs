//! Pure puzzle algorithms. All indices belong to the request. No persistent
//! identifiers, browser state, clock, host imports or global puzzle state.
mod check;
mod diagnostic;
mod graph;
mod regions;
mod sections;
mod solve;

use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Request {
    Limits(sections::Board),
    Witnesses(sections::Request),
    Partition(regions::Request),
    Inspect(diagnostic::Input),
    Solve(solve::Request),
    Validate(check::Request),
    Slitherlink(check::paths::Slitherlink),
    Components(Vec<Vec<usize>>),
    Tetromino(Vec<[i32; 2]>),
}

/// Execute a single JSON request natively or via WebAssembly. Invalid input
/// has no result, distinct from a successful check or an empty solution.
pub fn evaluate(bytes: &[u8]) -> Option<Vec<u8>> {
    let request = serde_json::from_slice(bytes).ok()?;
    match request {
        Request::Limits(board) => serde_json::to_vec(&sections::limits(board)?),
        Request::Witnesses(input) => serde_json::to_vec(&sections::witnesses(input)?),
        Request::Partition(request) => serde_json::to_vec(&regions::partition(request)?),
        Request::Inspect(input) => serde_json::to_vec(&diagnostic::inspect(input)?),
        Request::Solve(request) => serde_json::to_vec(&solve::solve(request)?),
        Request::Slitherlink(request) => serde_json::to_vec(&check::paths::slitherlink(request)?),
        Request::Validate(request) => serde_json::to_vec(&check::validate(request)?),
        Request::Components(graph) => serde_json::to_vec(&graph::components(&graph)?),
        Request::Tetromino(points) => serde_json::to_vec(&graph::tetromino(&points)?),
    }
    .ok()
}

// One synchronous exchange per instance. The host copies bytes between the
// calls, never during Rust execution. Rust owns the only allocation and never
// dereferences a host-supplied pointer. A failed request clears the response.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;
    const MAX_BYTES: usize = 16 * 1024 * 1024;
    thread_local! {
        static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn reserve(len: usize) -> *mut u8 {
        BUFFER.with_borrow_mut(|buffer| {
            buffer.clear();
            if !(1..=MAX_BYTES).contains(&len) {
                return std::ptr::null_mut();
            }
            buffer.resize(len, 0);
            buffer.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn run() -> *const u8 {
        BUFFER.with_borrow_mut(|buffer| {
            let result = super::evaluate(buffer);
            buffer.clear();
            match result {
                Some(bytes) if bytes.len() <= MAX_BYTES => {
                    *buffer = bytes;
                    buffer.as_ptr()
                }
                _ => std::ptr::null(),
            }
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn result_len() -> usize {
        BUFFER.with_borrow(Vec::len)
    }
}

#[cfg(test)]
mod tests {
    use super::evaluate;
    #[test]
    fn rejects_malformed_requests() {
        for bad in [
            "",
            "null",
            "{}",
            r#"{"components":[[1]]}"#,
            r#"{"components":[[1],[]]}"#,
        ] {
            assert_eq!(evaluate(bad.as_bytes()), None);
        }
        assert_eq!(
            evaluate(br#"{"components":[[2],[],[0]]}"#).unwrap(),
            b"[[0,2],[1]]"
        );
    }
}
