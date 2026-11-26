#!/usr/bin/env python3
"""
DNS Proxy Server for PrintLive MITM Proxy
Redirects certain domains to custom IPs (e.g., localhost for MITM proxy).
"""

import socket
import struct
import threading
import logging
import yaml
from pathlib import Path

CONFIG_PATH = Path(__file__).parent.parent / "config.yaml"
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


class DNSServer:
    def __init__(self, config: dict):
        self.config = config
        self.redirects = config.get("dns_redirects", {})
        self.upstream_dns = config.get("upstream_dns", "8.8.8.8")
        self.port = config.get("dns_port", 53)
        self.host = config.get("dns_host", "0.0.0.0")
        
    def resolve_upstream(self, domain: str) -> str:
        """Resolve domain using upstream DNS."""
        try:
            import socket as s
            # Simple DNS query
            sock = s.socket(s.AF_INET, s.SOCK_DGRAM)
            sock.settimeout(5)
            
            # Build DNS query
            query = self._build_dns_query(domain)
            sock.sendto(query, (self.upstream_dns, 53))
            data, _ = sock.recvfrom(512)
            sock.close()
            
            # Parse response
            return self._parse_dns_response(data)
        except Exception as e:
            logger.error(f"Upstream DNS failed for {domain}: {e}")
            return None
    
    def _build_dns_query(self, domain: str) -> bytes:
        """Build a simple DNS query packet."""
        # Transaction ID
        tid = 0x1234
        # Flags: standard query
        flags = 0x0100
        # Questions: 1
        questions = 1
        # Answer RRs, Authority RRs, Additional RRs: 0
        header = struct.pack(">HHHHHH", tid, flags, questions, 0, 0, 0)
        
        # Question section
        qname = b""
        for part in domain.split("."):
            qname += bytes([len(part)]) + part.encode()
        qname += b"\x00"
        qtype = 1  # A record
        qclass = 1  # IN
        question = qname + struct.pack(">HH", qtype, qclass)
        
        return header + question
    
    def _parse_dns_response(self, data: bytes) -> str:
        """Parse DNS response to extract IP address."""
        # Skip header (12 bytes) and question section
        # Find answer section
        try:
            # Simple parsing - look for 4-byte IP in answer
            # This is a simplified parser
            offset = 12
            # Skip question
            while data[offset] != 0:
                offset += data[offset] + 1
            offset += 5  # null byte + qtype + qclass
            
            # Parse answer
            # Name (possibly pointer)
            if data[offset] & 0xC0 == 0xC0:
                offset += 2
            else:
                while data[offset] != 0:
                    offset += data[offset] + 1
                offset += 1
            
            # Type, Class, TTL
            rtype, rclass, ttl = struct.unpack(">HHI", data[offset:offset+8])
            offset += 8
            
            # RDLENGTH
            rdlength = struct.unpack(">H", data[offset:offset+2])[0]
            offset += 2
            
            if rtype == 1 and rdlength == 4:  # A record
                ip = ".".join(str(b) for b in data[offset:offset+4])
                return ip
        except Exception as e:
            logger.error(f"Failed to parse DNS response: {e}")
        return None
    
    def handle_query(self, data: bytes, addr: tuple):
        """Handle incoming DNS query."""
        try:
            # Parse query to get domain
            domain = self._parse_query_domain(data)
            logger.info(f"DNS query for: {domain} from {addr}")
            
            # Check redirects
            if domain in self.redirects:
                target_ip = self.redirects[domain]
                logger.info(f"Redirecting {domain} -> {target_ip}")
                response = self._build_dns_response(data, target_ip)
                self.sock.sendto(response, addr)
                return
            
            # Resolve via upstream
            ip = self.resolve_upstream(domain)
            if ip:
                response = self._build_dns_response(data, ip)
                self.sock.sendto(response, addr)
            else:
                # Send NXDOMAIN
                response = self._build_nxdomain(data)
                self.sock.sendto(response, addr)
                
        except Exception as e:
            logger.error(f"Error handling DNS query: {e}")
    
    def _parse_query_domain(self, data: bytes) -> str:
        """Extract domain name from DNS query."""
        offset = 12
        domain_parts = []
        while data[offset] != 0:
            length = data[offset]
            domain_parts.append(data[offset+1:offset+1+length].decode())
            offset += length + 1
        return ".".join(domain_parts)
    
    def _build_dns_response(self, query: bytes, ip: str) -> bytes:
        """Build DNS response with given IP."""
        # Copy transaction ID and flags
        tid = query[:2]
        flags = struct.pack(">H", 0x8180)  # Standard response, no error
        
        # Questions: 1, Answers: 1
        counts = struct.pack(">HHHH", 1, 1, 0, 0)
        
        # Question section (copy from query)
        offset = 12
        while query[offset] != 0:
            offset += query[offset] + 1
        offset += 5
        question = query[12:offset]
        
        # Answer section
        # Name (pointer to question)
        answer_name = b"\xc0\x0c"
        # Type A, Class IN, TTL 300
        answer_meta = struct.pack(">HHIH", 1, 1, 300, 4)
        # IP address
        ip_bytes = bytes(int(x) for x in ip.split("."))
        answer = answer_name + answer_meta + ip_bytes
        
        return tid + flags + counts + question + answer
    
    def _build_nxdomain(self, query: bytes) -> bytes:
        """Build NXDOMAIN response."""
        tid = query[:2]
        flags = struct.pack(">H", 0x8183)  # NXDOMAIN
        counts = struct.pack(">HHHH", 1, 0, 0, 0)
        offset = 12
        while query[offset] != 0:
            offset += query[offset] + 1
        offset += 5
        question = query[12:offset]
        return tid + flags + counts + question
    
    def start(self):
        """Start the DNS server."""
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.bind((self.host, self.port))
        logger.info(f"DNS server listening on {self.host}:{self.port}")
        
        while True:
            try:
                data, addr = self.sock.recvfrom(512)
                # Handle in thread to not block
                threading.Thread(target=self.handle_query, args=(data, addr), daemon=True).start()
            except Exception as e:
                logger.error(f"DNS server error: {e}")


def main():
    config = {}
    if CONFIG_PATH.exists():
        with open(CONFIG_PATH) as f:
            config = yaml.safe_load(f) or {}
    
    dns_server = DNSServer(config)
    try:
        dns_server.start()
    except KeyboardInterrupt:
        logger.info("DNS server stopped")


if __name__ == "__main__":
    main()