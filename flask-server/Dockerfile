FROM python:slim-bookworm AS base

RUN apt-get -y update && apt-get install -y --no-install-recommends  \
    build-essential  \
    libusb-1.0-0-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*


WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

CMD ["python", "flask_server.py"]