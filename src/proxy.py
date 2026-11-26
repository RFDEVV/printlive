#!/usr/bin/env python3
"""
PrintLive MITM Proxy - Custom AI Router
Intercepts HTTPS traffic and routes AI API requests to custom endpoints.
Similar to 9router but with DNS proxy and custom AI routing.
"""

import asyncio
import json
import logging
import os
import ssl
import sys
from pathlib import Path

import yaml
import dns.resolver
import dns.server
from mitmproxy import http, ctx
from mitmproxy.tools.dump import DumpMaster
from mitmproxy.options import Options

# Configuration
CONFIG_PATH = Path(__file__).parent.parent / "config.yaml"

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


class AIProxyAddon:
    """MITM addon that routes AI API requests to custom endpoints."""
    
    def __init__(self, config: dict):
        self.config = config
        self.ai_routes = config.get("ai_routes", {})
        self.custom_ai_url = config.get("custom_ai_url", "")
        self.custom_ai_key = config.get("custom_ai_key", "")
        
    def request(self, flow: http.HTTPFlow):
        """Intercept and modify requests."""
        host = flow.request.pretty_host
        
        # Check if this is an AI API request
        for route_pattern, route_config in self.ai_routes.items():
            if route_pattern in host or route_pattern in flow.request.path:
                logger.info(f"Intercepted AI request: {host}{flow.request.path}")
                
                # Route to custom AI endpoint
                if self.custom_ai_url:
                    new_url = self.custom_ai_url + flow.request.path
                    flow.request.url = new_url
                    
                    # Update host header
                    flow.request.headers["Host"] = self.custom_ai_url.split("//")[-1].split("/")[0]
                    
                    # Update authorization if custom key provided
                    if self.custom_ai_key:
                        flow.request.headers["Authorization"] = f"Bearer {self.custom_ai_key}"
                    
                    logger.info(f"Routed to: {new_url}")
                break
        
        # Log all requests for debugging
        logger.debug(f"Request: {flow.request.method} {host}{flow.request.path}")
    
    def response(self, flow: http.HTTPFlow):
        """Intercept and modify responses."""
        # Add custom headers
        flow.response.headers["X-Proxy"] = "PrintLive-MITM"
        
        # Log response status
        logger.debug(f"Response: {flow.response.status_code} for {flow.request.pretty_host}")


class DNSProxy:
    """Simple DNS proxy that redirects certain domains."""
    
    def __init__(self, config: dict):
        self.config = config
        self.redirects = config.get("dns_redirects", {})
        self.upstream_dns = config.get("upstream_dns", "8.8.8.8")
        
    def resolve(self, domain: str) -> str:
        """Resolve domain, applying redirects if configured."""
        if domain in self.redirects:
            target = self.redirects[domain]
            logger.info(f"DNS redirect: {domain} -> {target}")
            return target
        
        # Default: resolve normally
        try:
            resolver = dns.resolver.Resolver()
            resolver.nameservers = [self.upstream_dns]
            answer = resolver.resolve(domain, "A")
            return str(answer[0])
        except Exception as e:
            logger.error(f"DNS resolution failed for {domain}: {e}")
            return None


def load_config() -> dict:
    """Load configuration from YAML file."""
    if CONFIG_PATH.exists():
        with open(CONFIG_PATH) as f:
            return yaml.safe_load(f) or {}
    return {}


async def start_proxy(config: dict):
    """Start the MITM proxy."""
    proxy_port = config.get("proxy_port", 8080)
    proxy_host = config.get("proxy_host", "0.0.0.0")
    
    opts = Options(listen_host=proxy_host, listen_port=proxy_port)
    master = DumpMaster(opts, with_termlog=True, termlog_verbosity="info")
    
    addon = AIProxyAddon(config)
    master.addons.add(addon)
    
    logger.info(f"Starting MITM proxy on {proxy_host}:{proxy_port}")
    logger.info(f"Custom AI URL: {config.get('custom_ai_url', 'Not configured')}")
    logger.info(f"DNS redirects: {config.get('dns_redirects', {})}")
    
    await master.run()


def main():
    """Main entry point."""
    config = load_config()
    
    if not config:
        logger.warning("No config found, using defaults")
        config = {
            "proxy_port": 8080,
            "proxy_host": "0.0.0.0",
            "custom_ai_url": "",
            "custom_ai_key": "",
            "ai_routes": {},
            "dns_redirects": {},
            "upstream_dns": "8.8.8.8"
        }
    
    try:
        asyncio.run(start_proxy(config))
    except KeyboardInterrupt:
        logger.info("Proxy stopped by user")
    except Exception as e:
        logger.error(f"Proxy error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()