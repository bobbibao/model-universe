"""Runs in a cell of Google Colab, for `pnpm dev --colab`: Ollama with the models of the shop.

The cell ends when nobody has asked anything for a while, and gives the machine back, because Colab counts the hours.
"""

import collections
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request

ADDRESS = "127.0.0.1:11434"
MODEL = os.environ["MODEL"]
EMBEDDING_MODEL = os.environ["EMBEDDING_MODEL"]
CONTEXT_LENGTH = int(os.environ["CONTEXT_LENGTH"])
IDLE_MINUTES = int(os.environ["IDLE_MINUTES"])
SETTINGS = {
    "OLLAMA_HOST": ADDRESS,
    "OLLAMA_FLASH_ATTENTION": "1",
    "OLLAMA_KV_CACHE_TYPE": "q8_0",
    # The model and the one for embeddings fit in the 24 GB of an L4 together, for two questions at a time: a customer
    # does not wait until the work of the admin site is done.
    "OLLAMA_MAX_LOADED_MODELS": "2",
    "OLLAMA_NUM_PARALLEL": "2",
}
# As long as a real question: a short one leaves most of the first minute to the first customer.
WARM_UP = "Shop bán mô hình. " * 400
INSTALL = (
    "set -eo pipefail; command -v zstd >/dev/null || apt-get install -y -qq zstd; "
    "command -v ollama >/dev/null || curl -fsSL https://ollama.com/install.sh | sh"
)

last_question = time.monotonic()
log: collections.deque[str] = collections.deque(maxlen=20)


def say(text: str) -> None:
    print(f"  Colab: {text}", flush=True)


def run(*command: str) -> None:
    done = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, check=False)  # noqa: S603
    if done.returncode != 0:
        # Above it are the many steps of a progress bar.
        raise RuntimeError(done.stdout.strip().splitlines()[-1])


def follow(server: subprocess.Popen[str]) -> None:
    """Ollama writes one line for each request; looking which models it has (GET) is no question."""
    global last_question
    for line in server.stdout or ():
        log.append(line)
        if " POST " in line:
            last_question = time.monotonic()


def is_up() -> bool:
    try:
        urllib.request.urlopen(f"http://{ADDRESS}/api/version", timeout=2)
    except OSError:
        return False
    return True


def load(model: str) -> None:
    """With an answer, as the first one takes a minute. The length is that of the profile, else it is loaded again."""
    options = {"num_ctx": CONTEXT_LENGTH, "num_predict": 1}
    body = {"model": model, "prompt": WARM_UP, "stream": False, "options": options, "keep_alive": f"{IDLE_MINUTES}m"}
    urllib.request.urlopen(f"http://{ADDRESS}/api/generate", json.dumps(body).encode(), timeout=600).read()


def serve() -> None:
    say("đang cài Ollama")
    run("bash", "-c", INSTALL)
    server = subprocess.Popen(
        ["ollama", "serve"],  # noqa: S607
        env={**os.environ, **SETTINGS},
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    threading.Thread(target=follow, args=(server,), daemon=True).start()
    while not is_up():
        if server.poll() is not None:
            raise RuntimeError("".join(log))
        time.sleep(1)
    say(f"đang tải mô hình {MODEL}, vài phút")
    run("ollama", "pull", MODEL)
    say("đang nạp mô hình vào GPU")
    load(MODEL)
    # Last: once both are there, `pnpm dev` takes the machine as ready.
    run("ollama", "pull", EMBEDDING_MODEL)
    while time.monotonic() - last_question < IDLE_MINUTES * 60:
        if server.poll() is not None:
            raise RuntimeError("".join(log))
        # A cell that says nothing loses its line after some minutes, and 20 minutes later Colab takes the machine.
        print(".", end="", file=sys.stderr, flush=True)
        time.sleep(30)
    say(f"{IDLE_MINUTES} phút không ai hỏi AI, nên máy được trả lại. Cần tiếp thì chạy lại `pnpm dev --colab`.")


try:
    serve()
except Exception as error:
    say(f"không chạy được Ollama: {error}")
finally:
    from google.colab import runtime

    runtime.unassign()
