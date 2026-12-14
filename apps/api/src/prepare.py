"""Instalação opcional em Linux x86-64. Nenhum download ocorre na execução do servidor."""
from pathlib import Path
import hashlib
import os
import platform
import subprocess
import sys
import urllib.request
import venv

ROOT = Path.home() / ".local/share/arturo/engine"
MODEL = "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf"
SHA = "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db"
WHEEL = "https://github.com/abetlen/llama-cpp-python/releases/download/v0.3.38/llama_cpp_python-0.3.38-py3-none-manylinux2014_x86_64.manylinux_2_17_x86_64.whl#sha256=9a27213ff2b65614f3a25d87cf1721829588ed475650e84ded16a8dedb033426"


def verify(path):
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != SHA:
            sys.exit("Modelo inesperado. A instalação foi interrompida.")


if __name__ == "__main__":
    if platform.system() != "Linux" or platform.machine() != "x86_64" or sys.version_info[:2] != (3, 12):
        sys.exit("Use Linux x86-64 com Python 3.12.")
    os.umask(0o077)
    ROOT.mkdir(parents=True, exist_ok=True)
    target = ROOT / "model.gguf"
    if not target.exists():
        partial = ROOT / "model.part"
        urllib.request.urlretrieve(MODEL, partial)
        verify(partial)
        partial.rename(target)
    else:
        verify(target)
    venv.create(ROOT / "venv", with_pip=True)
    subprocess.run([ROOT / "venv/bin/python", "-m", "pip", "install", "--only-binary=:all:",
                    WHEEL, "numpy==2.5.5", "typing_extensions==4.16.0", "diskcache==5.6.3",
                    "jinja2==3.1.6", "MarkupSafe==3.0.4"], check=True)
    print("Modelo preparado. Inicie o serviço com ARTURO_LOCAL_USER definido.")
