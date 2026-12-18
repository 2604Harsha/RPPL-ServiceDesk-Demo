import os
import jwt
import secrets
import hashlib
from datetime import datetime, timedelta, timezone
from pwdlib import PasswordHash
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from database import get_db
from models import User, Department, SubDepartment
from department_services import normalize_department, normalize_sap_module

SECRET_KEY = os.environ['SECRET_KEY']
ALGORITHM = 'HS256'
TOKEN_MINUTES = int(os.getenv('ACCESS_TOKEN_EXPIRE_MINUTES', '60'))
password_hasher = PasswordHash.recommended()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl='/api/auth/login')


def hash_password(password):
    return password_hasher.hash(password)


def verify_password(password, hashed_password):
    if not hashed_password:
        return False
    return password_hasher.verify(password, hashed_password)


def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def generate_token():
    return secrets.token_urlsafe(32)


def create_access_token(user, workspace, sap_module=None):
    payload = {
        'sub': str(user.id),
        'version': user.token_version,
        'workspace': workspace,
        'sap_module': sap_module,
        'exp': datetime.now(timezone.utc) + timedelta(minutes=TOKEN_MINUTES),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def validate_session_workspace(db, user, workspace, sap_module):
    role = str(user.role or '').strip().lower()
    denied = HTTPException(403, 'Workspace access denied. Please sign in again.')
    if workspace not in {'IT', 'SAP', 'ADMIN'}:
        raise denied
    if workspace == 'SAP':
        if sap_module not in {'PS', 'MM', 'FI', 'PM'}:
            raise denied
    elif sap_module is not None:
        raise denied
    if workspace == 'ADMIN':
        if role != 'admin':
            raise denied
        return
    if role not in {'employee', 'agent', 'manager'}:
        raise denied
    if workspace == 'IT' and role == 'employee':
        return
    department = db.get(Department, user.department_id) if user.department_id else None
    if not department or not department.is_active:
        raise denied
    if normalize_department(department.code) != workspace:
        raise denied
    if workspace == 'IT' or role == 'manager':
        return
    module = db.get(SubDepartment, user.sub_department_id) if user.sub_department_id else None
    if (not module or not module.is_active or module.department_id != department.id
            or normalize_sap_module(module.name) != sap_module):
        raise denied


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM], options={'require': ['sub', 'exp', 'version', 'workspace']})
        if 'sap_module' not in payload:
            raise jwt.InvalidTokenError('Missing sap_module claim')
        user_id = int(payload['sub'])
    except (jwt.PyJWTError, ValueError, KeyError, TypeError):
        raise HTTPException(401, 'Invalid or expired session. Please sign in again.')
    user = db.get(User, user_id)
    if not user or not user.is_active or payload.get('version') != user.token_version:
        raise HTTPException(401, 'Account or session unavailable')
    validate_session_workspace(db, user, payload['workspace'], payload['sap_module'])
    return user


def require_admin(user: User = Depends(get_current_user)):
    if user.role != 'admin':
        raise HTTPException(403, 'Administrator access required')
    return user
