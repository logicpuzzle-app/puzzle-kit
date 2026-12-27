//! Number16 for the Sudoku URL payload. Positions are row-major offsets.
//! No identities, settings or answer-layer data cross this boundary.
use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum Url {
    Decode { rows: u8, cols: u8, data: String },
    Encode { rows: u8, cols: u8, values: Vec<u8> },
}

impl Url {
    pub(crate) fn evaluate(self) -> Option<Vec<u8>> {
        match self {
            Self::Decode { rows, cols, data } => {
                serde_json::to_vec(&decode(rows, cols, data.as_bytes())?).ok()
            }
            Self::Encode { rows, cols, values } => {
                serde_json::to_vec(&encode(rows, cols, &values)?).ok()
            }
        }
    }
}

fn hex(ch: u8) -> Option<u8> {
    match ch {
        b'0'..=b'9' => Some(ch - b'0'),
        b'a'..=b'f' => Some(ch - b'a' + 10),
        _ => None,
    }
}

fn decode(rows: u8, cols: u8, data: &[u8]) -> Option<Vec<u8>> {
    let size = usize::from(rows) * usize::from(cols);
    let max = rows.max(cols);
    if size == 0 || data.len() > size * 3 {
        return None;
    }
    // Early Kit links used a-z for blanks. An a-f token cannot
    // denote a Sudoku digit on small grids. Select one alphabet for
    // the entire payload, never mix offsets halfway through a row.
    // Some complete early links contain only g-z. Prefer a complete
    // legacy encoding to treating it as an abbreviated modern link.
    let legacy_len = || {
        data.iter()
            .map(|&ch| {
                if ch.is_ascii_lowercase() {
                    usize::from(ch - b'a') + 1
                } else {
                    1
                }
            })
            .sum::<usize>()
    };
    let old = max < 10 && (data.iter().any(|b| matches!(b, b'a'..=b'f')) || legacy_len() == size);
    let first = if old { b'a' } else { b'g' };
    let mut cells = vec![0; size];
    let mut at = 0;
    let mut bytes = data.iter().copied();
    while let Some(ch) = bytes.next() {
        if (first..=b'z').contains(&ch) {
            at += usize::from(ch - first) + 1;
            if at > size {
                return None;
            }
            continue;
        }
        let value = match ch {
            b'.' => 0,
            b'-' => {
                let n = (hex(bytes.next()?)? << 4) + hex(bytes.next()?)?;
                if n < 16 {
                    return None;
                }
                n
            }
            _ => hex(ch)?,
        };
        if value > max {
            return None;
        }
        *cells.get_mut(at)? = value;
        at += 1;
    }
    // Short editor links omit trailing blanks.
    Some(cells)
}

fn encode(rows: u8, cols: u8, values: &[u8]) -> Option<String> {
    let size = usize::from(rows) * usize::from(cols);
    if size == 0 || values.len() != size {
        return None;
    }
    let mut result = String::new();
    let mut blanks = 0;
    // The generic editor also exposes a legacy rectangular export.
    let (start, limit) = if rows != cols && rows.max(cols) < 10 {
        (b'a', 26)
    } else {
        (b'g', 20)
    };
    let flush = |s: &mut String, n: u8| {
        if n > 0 {
            s.push(char::from(start + n - 1));
        }
    };
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    for &value in values {
        if value > rows.max(cols) {
            return None;
        }
        if value == 0 {
            blanks += 1;
            if blanks == limit {
                flush(&mut result, blanks);
                blanks = 0;
            }
            continue;
        }
        flush(&mut result, blanks);
        blanks = 0;
        if value >= 16 {
            result.push('-');
            result.push(char::from(DIGITS[usize::from(value >> 4)]));
        }
        result.push(char::from(DIGITS[usize::from(value & 15)]));
    }
    flush(&mut result, blanks);
    Some(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skips_cover_one_through_twenty_and_cross_rows() {
        for blanks in 1..=80 {
            let mut input = vec![0; 81];
            input[blanks] = 6;
            let body = encode(9, 9, &input).unwrap();
            assert_eq!(decode(9, 9, body.as_bytes()), Some(input));
        }
        assert_eq!(encode(9, 9, &[0; 81]).as_deref(), Some("zzzzg"));
        assert_eq!(&decode(4, 4, b"1j2").unwrap()[..6], &[1, 0, 0, 0, 0, 2]);
    }

    #[test]
    fn supported_sizes_and_multi_character_digits() {
        for n in [4, 6, 9, 16, 25] {
            let mut input = vec![0; usize::from(n) * usize::from(n)];
            for digit in 1..=n {
                input[usize::from(digit - 1)] = digit;
            }
            let body = encode(n, n, &input).unwrap();
            assert_eq!(decode(n, n, body.as_bytes()), Some(input));
        }
        assert_eq!(
            &decode(25, 25, b"af-10g-19").unwrap()[..5],
            &[10, 15, 16, 0, 25]
        );
    }

    #[test]
    fn accepts_old_small_links_and_literal_blanks() {
        assert_eq!(&decode(9, 9, b"1a2b3").unwrap()[..6], &[1, 0, 2, 0, 0, 3]);
        assert_eq!(decode(2, 3, b"f"), Some(vec![0; 6]));
        assert_eq!(encode(2, 3, &[0; 6]).as_deref(), Some("f"));
        assert_eq!(decode(4, 4, b"g1h").unwrap()[7], 1);
        assert_eq!(decode(4, 4, b"g1t").unwrap()[1], 1);
        assert_eq!(decode(9, 9, b"zzzc"), Some(vec![0; 81]));
        assert_eq!(decode(2, 2, b".021"), Some(vec![0, 0, 2, 1]));
    }

    #[test]
    fn rejects_invalid_digits_and_trailing_overflow() {
        for data in [
            "5", "1/", "?", "w", "v1", "v.", "v0", "vg", "-", "-1", "-ff", "-0a", "-1g", "１",
        ] {
            assert_eq!(decode(4, 4, data.as_bytes()), None, "{data}");
        }
        assert_eq!(decode(16, 16, b"-11"), None);
        assert_eq!(decode(0, 1, b""), None);
        assert_eq!(encode(2, 2, &[0, 0, 0, 3]), None);
        assert_eq!(encode(2, 2, &[1, 2, 1]), None);
    }
}
