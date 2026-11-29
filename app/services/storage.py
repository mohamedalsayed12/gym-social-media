"""Where workout photos live.

Local disk is fine for development, but containers lose their disk on redeploy and can't share it
between replicas, so production should set S3_BUCKET. The bucket stays private; readers get
short-lived presigned links instead. Local files use the same idea: a signed URL that expires,
so a photo name is not a permanent public address.
"""

import hashlib
import hmac
import re
import time
from functools import lru_cache
from pathlib import Path
from typing import Protocol

from app.core.config import settings

_SAFE_KEY = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp)$")


class PhotoStorage(Protocol):
    def save(self, key: str, data: bytes, content_type: str) -> None: ...

    def delete(self, key: str) -> None: ...

    def url(self, key: str) -> str: ...


class LocalStorage:
    def __init__(self, directory: Path):
        self.directory = directory
        self.directory.mkdir(parents=True, exist_ok=True)

    def save(self, key: str, data: bytes, content_type: str) -> None:
        if not _SAFE_KEY.fullmatch(key):
            raise ValueError("Invalid photo name")
        (self.directory / key).write_bytes(data)

    def delete(self, key: str) -> None:
        path = self.path_for(key)
        if path is not None:
            path.unlink(missing_ok=True)

    def path_for(self, key: str) -> Path | None:
        if not _SAFE_KEY.fullmatch(key):
            return None
        path = (self.directory / key).resolve()
        if self.directory.resolve() not in path.parents or not path.is_file():
            return None
        return path

    def signature(self, key: str, expires: int) -> str:
        message = f"{key}:{expires}".encode()
        return hmac.new(settings.secret_key.encode(), message, hashlib.sha256).hexdigest()

    def valid_signature(self, key: str, expires: int, signature: str) -> bool:
        if not _SAFE_KEY.fullmatch(key) or not signature:
            return False
        expected = self.signature(key, expires)
        if len(signature) != len(expected) or not hmac.compare_digest(expected, signature):
            return False
        return expires >= int(time.time())

    def url(self, key: str) -> str:
        expires = int(time.time()) + settings.s3_url_expire_seconds
        return f"/media/{key}?exp={expires}&sig={self.signature(key, expires)}"


class S3Storage:
    def __init__(self, bucket: str, region: str | None = None, endpoint_url: str | None = None):
        import boto3

        self.bucket = bucket
        self.client = boto3.client("s3", region_name=region, endpoint_url=endpoint_url)

    def save(self, key: str, data: bytes, content_type: str) -> None:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def url(self, key: str) -> str:
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=settings.s3_url_expire_seconds,
        )


@lru_cache
def get_storage() -> PhotoStorage:
    if settings.s3_bucket:
        return S3Storage(settings.s3_bucket, settings.s3_region, settings.s3_endpoint_url)
    return LocalStorage(settings.upload_dir)
