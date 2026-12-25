import tls from "node:tls";

export interface TlsInspectionResult {
  isHttps: boolean;
  valid: boolean;
  protocol?: string;
  issuer?: string;
  validTo?: string;
  daysUntilExpiry?: number;
  authorizationError?: string;
  error?: string;
}

export async function inspectTls(
  urlStr: string,
  timeoutMs: number,
): Promise<TlsInspectionResult> {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { isHttps: false, valid: false, error: "Invalid URL" };
  }

  if (parsed.protocol !== "https:") {
    return {
      isHttps: false,
      valid: false,
      error: "Site is served over plain HTTP (no TLS)",
    };
  }

  const host = parsed.hostname;
  const port = parsed.port ? Number(parsed.port) : 443;

  return new Promise<TlsInspectionResult>((resolve) => {
    let settled = false;
    const finish = (result: TlsInspectionResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    const socket = tls.connect({
      host,
      port,
      servername: host,
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });

    socket.once("secureConnect", () => {
      try {
        const cert = socket.getPeerCertificate();
        const protocol = socket.getProtocol() ?? undefined;
        const authorized = socket.authorized;
        const authErr = socket.authorizationError
          ? String(socket.authorizationError)
          : undefined;

        let validTo: string | undefined;
        let daysUntilExpiry: number | undefined;
        if (cert && cert.valid_to) {
          const expiryDate = new Date(cert.valid_to);
          if (!Number.isNaN(expiryDate.getTime())) {
            validTo = expiryDate.toISOString();
            daysUntilExpiry = Math.floor(
              (expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
            );
          }
        }

        const rawIssuer = cert?.issuer ? cert.issuer.O || cert.issuer.CN : undefined;
        const issuer = Array.isArray(rawIssuer) ? rawIssuer[0] : rawIssuer;

        finish({
          isHttps: true,
          valid: authorized && (daysUntilExpiry === undefined || daysUntilExpiry > 0),
          protocol,
          issuer,
          validTo,
          daysUntilExpiry,
          ...(authErr ? { authorizationError: authErr } : {}),
        });
      } catch (err) {
        finish({
          isHttps: true,
          valid: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    });

    socket.once("timeout", () => {
      finish({
        isHttps: true,
        valid: false,
        error: `TLS handshake timed out after ${timeoutMs}ms`,
      });
    });

    socket.once("error", (err) => {
      finish({
        isHttps: true,
        valid: false,
        error: err.message,
      });
    });
  });
}
