//! Health probe for the container `HEALTHCHECK`: the image is distroless, so there is no curl.

use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

pub const DEFAULT_PORT: u16 = 8080;
pub const TIMEOUT: Duration = Duration::from_secs(4);

/// Port of the local server: `PORT` as the server reads it, else 8080.
pub fn port_from(get: impl Fn(&str) -> Option<String>) -> u16 {
    get("PORT")
        .and_then(|port| port.parse().ok())
        .unwrap_or(DEFAULT_PORT)
}

/// Sends a plain HTTP request to `/health` on localhost and checks for a 2xx status.
pub async fn check_health(port: u16) -> bool {
    tokio::time::timeout(TIMEOUT, request_health(port))
        .await
        .unwrap_or(false)
}

async fn request_health(port: u16) -> bool {
    let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)).await else {
        return false;
    };
    let request = "GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n";
    if stream.write_all(request.as_bytes()).await.is_err() {
        return false;
    }
    let mut buf = [0u8; 32];
    let mut read = 0;
    while read < 12 {
        match stream.read(&mut buf[read..]).await {
            Ok(0) | Err(_) => break,
            Ok(n) => read += n,
        }
    }
    // "HTTP/1.1 2xx"
    read >= 12 && buf.starts_with(b"HTTP/1.") && buf[9] == b'2'
}
