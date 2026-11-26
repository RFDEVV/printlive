# PrintLive MITM Proxy

MITM (Man-in-the-Middle) proxy with DNS server for custom AI routing.
Similar to 9router - intercepts AI API requests and routes them to custom endpoints.

## Features

- 🔒 **MITM HTTPS Proxy** - Intercept and modify HTTPS traffic
- 🌐 **DNS Proxy** - Redirect domains to custom IPs
- 🤖 **Custom AI Routing** - Route OpenAI/Anthropic/etc. to your custom AI
- 📝 **Request/Response Logging** - Full traffic inspection
- ⚙️ **YAML Configuration** - Easy to configure

## Architecture

```
Client App → DNS Proxy (port 53) → MITM Proxy (port 8080) → Custom AI / Original API
```

## Setup

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Configure
Edit `config.yaml`:
```yaml
# Custom AI endpoint
custom_ai_url: "https://your-custom-ai.com/v1"
custom_ai_key: "your-api-key"

# Domains to intercept
ai_routes:
  - "api.openai.com"
  - "api.anthropic.com"

# DNS redirects
dns_redirects:
  "api.openai.com": "127.0.0.1"
```

### 3. Install CA Certificate
The MITM proxy generates a CA certificate. Install it on your system:
- Windows: Import `~/.mitmproxy/mitmproxy-ca-cert.cer` to Trusted Root Certification Authorities
- macOS: Add to Keychain Access
- Linux: Copy to `/usr/local/share/ca-certificates/`

### 4. Configure DNS
Set your system DNS to `127.0.0.1` (or run DNS server on port 53).

### 5. Configure Proxy
Set your system HTTP/HTTPS proxy to `127.0.0.1:8080`.

### 6. Run

**Start MITM Proxy:**
```bash
python src/proxy.py
```

**Start DNS Server (separate terminal):**
```bash
python src/dns_server.py
```

## Usage with "Anti Gravity"

1. Configure your AI tool to use proxy `127.0.0.1:8080`
2. Set DNS to `127.0.0.1`
3. All AI API requests will be routed to your custom AI endpoint
4. Responses will be modified to match expected format

## Configuration Options

| Option | Description | Default |
|--------|-------------|---------|
| `proxy_host` | Proxy listen address | `0.0.0.0` |
| `proxy_port` | Proxy listen port | `8080` |
| `custom_ai_url` | Custom AI endpoint URL | `` |
| `custom_ai_key` | Custom AI API key | `` |
| `ai_routes` | Domains/paths to intercept | `[]` |
| `dns_redirects` | Domain → IP redirects | `{}` |
| `upstream_dns` | Upstream DNS server | `8.8.8.8` |
| `dns_port` | DNS server port | `53` |

## How It Works

1. **DNS Resolution**: When an app tries to resolve `api.openai.com`, the DNS proxy returns `127.0.0.1` instead of the real IP.
2. **MITM Proxy**: The app connects to `127.0.0.1:8080` (the proxy), which establishes a TLS connection using a custom CA certificate.
3. **Request Routing**: The proxy intercepts the request, modifies the URL to point to your custom AI, and forwards it.
4. **Response Modification**: The proxy can modify responses before returning them to the client.

## Security Note

This tool is for development/testing purposes. The MITM proxy requires installing a custom CA certificate on your system, which allows it to decrypt HTTPS traffic. Only use this on systems you control.

## License

ISC License