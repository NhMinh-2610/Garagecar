"""Run the existing Nginx/FastAPI stack on one Railway service and dynamic PORT."""

import os
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path


def nginx_config(port, upstream_port, workdir, railway_edge):
    template = Path(__file__).with_name("nginx.conf.template").read_text()
    # This image's public port is reached through Railway's edge, which sets
    # X-Real-IP. Outside Railway, ignore incoming proxy headers completely.
    client = "$http_x_real_ip" if railway_edge else "$remote_addr"
    return (
        template.replace("__PORT__", str(port))
        .replace("__UPSTREAM_PORT__", str(upstream_port))
        .replace("__WORKDIR__", str(workdir))
        .replace("__CLIENT_IP__", client)
    )


def main():
    port = int(os.environ.get("PORT", "8080"))
    if not 1 <= port <= 65535:
        raise ValueError("PORT must be between 1 and 65535")
    upstream_port = 8001 if port == 8000 else 8000
    stopped = False
    processes = []

    def stop(signum, frame):
        nonlocal stopped
        stopped = True

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    with tempfile.TemporaryDirectory(prefix="garagecar-") as workdir:
        config = Path(workdir) / "nginx.conf"
        config.write_text(
            nginx_config(
                port,
                upstream_port,
                workdir,
                bool(os.environ.get("RAILWAY_ENVIRONMENT_ID")),
            )
        )
        subprocess.run(["nginx", "-t", "-c", str(config)], check=True)
        try:
            processes.append(
                subprocess.Popen(
                    [
                        sys.executable,
                        "-m",
                        "uvicorn",
                        "main:app",
                        "--host",
                        "127.0.0.1",
                        "--port",
                        str(upstream_port),
                        "--workers",
                        "1",
                        "--proxy-headers",
                        "--forwarded-allow-ips",
                        "127.0.0.1",
                    ]
                )
            )
            processes.append(
                subprocess.Popen(["nginx", "-c", str(config), "-g", "daemon off;"])
            )
            print(f"GarageCar listening on PORT {port}", flush=True)
            while not stopped:
                if any(process.poll() is not None for process in processes):
                    return 1
                time.sleep(0.25)
            return 0
        finally:
            for process in processes:
                if process.poll() is None:
                    process.terminate()
            deadline = time.monotonic() + 15
            for process in processes:
                try:
                    process.wait(timeout=max(0, deadline - time.monotonic()))
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


if __name__ == "__main__":
    sys.exit(main())
