"""Worker Linux de uma etapa. Recebe JSON por stdin e emite fragmentos de texto por stdout."""
import ctypes
import errno
import hashlib
import json
import resource
import sys


def restrict():
    resource.setrlimit(resource.RLIMIT_CPU, (150, 160))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    # O filtro é instalado antes de ler o pedido ou carregar bibliotecas do modelo.
    sec = ctypes.CDLL("libseccomp.so.2")
    sec.seccomp_init.restype = ctypes.c_void_p
    ctx = ctypes.c_void_p(sec.seccomp_init(0x7fff0000))
    if not ctx:
        raise RuntimeError()
    for name in ("socket", "socketpair", "connect", "bind", "listen", "accept", "accept4",
                 "execve", "execveat", "fork", "vfork", "ptrace", "io_uring_setup"):
        nr = sec.seccomp_syscall_resolve_name(name.encode())
        if nr < 0 or sec.seccomp_rule_add(ctx, 0x50000 | errno.EPERM, nr, 0):
            raise RuntimeError()
    if sec.seccomp_load(ctx):
        raise RuntimeError()
    sec.seccomp_release(ctx)


def main():
    restrict()
    import socket
    try:
        socket.socket()
    except PermissionError:
        pass
    else:
        raise RuntimeError()
    from llama_cpp import Llama
    model_path, expected = sys.argv[1:]
    with open(model_path, "rb") as weights:
        if hashlib.file_digest(weights, "sha256").hexdigest() != expected:
            raise ValueError()
    request = json.load(sys.stdin)
    llm = Llama(model_path=model_path, n_ctx=4096, n_threads=2, n_threads_batch=2,
                n_batch=256, verbose=False, n_gpu_layers=0, chat_format="chatml")
    prompt = request["text"].replace("<|", "< |").replace("|>", "| >")
    messages = [{"role": "system", "content": "Responda em português brasileiro. Seja preciso e conciso. Nunca afirme ter executado comandos ou consultado a internet."},
                {"role": "user", "content": prompt}]
    if len(llm.tokenize(prompt.encode())) > 3550:
        raise ValueError()
    for chunk in llm.create_chat_completion(messages=messages, temperature=0, max_tokens=320,
                                            stream=True, seed=42):
        choice = chunk["choices"][0]
        text = choice["delta"].get("content")
        if text:
            print(text, end="", flush=True)
        if choice.get("finish_reason") == "length":
            print("\n[Resposta interrompida no limite local de 320 tokens.]", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit(1)
