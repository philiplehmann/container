use atlas_rs::health_probe::{DEFAULT_PORT, check_health, port_from};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

/// Serves a single connection with the given raw response and returns the port.
async fn serve_once(response: &'static str) -> u16 {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = listener.local_addr().unwrap().port();
    tokio::spawn(async move {
        let (mut stream, _) = listener.accept().await.unwrap();
        let mut buf = [0u8; 1024];
        let _ = stream.read(&mut buf).await;
        let _ = stream.write_all(response.as_bytes()).await;
    });
    port
}

#[tokio::test]
async fn test_healthy_on_2xx() {
    let port = serve_once("HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\nOk").await;
    assert!(check_health(port).await);
}

#[tokio::test]
async fn test_unhealthy_on_error_status() {
    let port = serve_once("HTTP/1.1 503 Service Unavailable\r\ncontent-length: 0\r\n\r\n").await;
    assert!(!check_health(port).await);
}

#[tokio::test]
async fn test_unhealthy_without_server() {
    // Bind and drop to get a port nothing listens on
    let port = TcpListener::bind(("127.0.0.1", 0))
        .await
        .unwrap()
        .local_addr()
        .unwrap()
        .port();
    assert!(!check_health(port).await);
}

#[test]
fn test_port_from_env() {
    assert_eq!(port_from(|_| None), DEFAULT_PORT);
    assert_eq!(port_from(|_| Some("9000".to_string())), 9000);
    assert_eq!(port_from(|_| Some("invalid".to_string())), DEFAULT_PORT);
}
