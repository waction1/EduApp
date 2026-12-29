"""Redis (rate limit, pub/sub) and MinIO helpers."""
import io
import json

import redis
from minio import Minio
from minio.deleteobjects import DeleteObject

from .config import settings

redis_client = redis.Redis.from_url(settings.redis_url, decode_responses=True)


def storage() -> Minio:
    return Minio(settings.minio_endpoint, settings.minio_access_key, settings.minio_secret_key, secure=False)


def ensure_bucket() -> None:
    client = storage()
    if not client.bucket_exists(settings.minio_bucket):
        client.make_bucket(settings.minio_bucket)


def put_video(key: str, data: bytes) -> None:
    storage().put_object(settings.minio_bucket, key, io.BytesIO(data), len(data), content_type="video/mp4")


def delete_objects(keys: list[str]) -> None:
    if keys:
        list(storage().remove_objects(settings.minio_bucket, [DeleteObject(k) for k in keys]))


def publish(user_id: str, payload: dict[str, str]) -> None:
    redis_client.publish(f"user:{user_id}", json.dumps(payload))


def put_object(key: str, data: bytes, mime: str) -> None:
    storage().put_object(settings.minio_bucket, key, io.BytesIO(data), len(data), content_type=mime)
