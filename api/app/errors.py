from pydantic import BaseModel


class Problem(BaseModel):
    code: str
    field: str | None


class ApiError(Exception):
    def __init__(self, status: int, code: str, field: str | None = None):
        self.status = status
        self.code = code
        self.field = field
