"""Tests for registration, login, logout and the current account."""

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db

User = get_user_model()

REGISTER = "/api/auth/register/"
LOGIN = "/api/auth/login/"
LOGOUT = "/api/auth/logout/"
ME = "/api/auth/me/"

PASSWORD = "labor-queue-2026"


@pytest.fixture
def api():
    return APIClient()


def auth_header(token):
    return {"HTTP_AUTHORIZATION": f"Token {token.key}"}


def test_api_requires_a_token_by_default():
    assert settings.REST_FRAMEWORK["DEFAULT_AUTHENTICATION_CLASSES"] == [
        "rest_framework.authentication.TokenAuthentication"
    ]
    assert settings.REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] == [
        "rest_framework.permissions.IsAuthenticated"
    ]


def test_registration_creates_account_with_hashed_password(api):
    response = api.post(
        REGISTER,
        {"username": "neu", "password": PASSWORD, "password_confirmation": PASSWORD},
        format="json",
    )

    assert response.status_code == 201
    assert response.data["token"]
    assert response.data["user"] == {"id": response.data["user"]["id"], "username": "neu"}

    user = User.objects.get(username="neu")
    assert user.password != PASSWORD
    assert user.check_password(PASSWORD)
    assert Token.objects.filter(user=user).count() == 1


def test_login_returns_token_and_account(api):
    User.objects.create_user(username="muster", password=PASSWORD)

    response = api.post(LOGIN, {"username": "muster", "password": PASSWORD}, format="json")

    assert response.status_code == 200
    assert response.data["user"]["username"] == "muster"
    assert Token.objects.get(user__username="muster").key == response.data["token"]


def test_registration_with_taken_name_is_rejected(api):
    User.objects.create_user(username="muster", password=PASSWORD)

    response = api.post(REGISTER, {"username": "muster", "password": PASSWORD}, format="json")

    assert response.status_code == 400
    assert response.data["username"] == ["Dieser Benutzername ist bereits vergeben."]
    assert User.objects.filter(username="muster").count() == 1


def test_registration_with_short_password_is_rejected_at_the_field(api):
    response = api.post(REGISTER, {"username": "kurz", "password": "kurz"}, format="json")

    assert response.status_code == 400
    assert "password" in response.data
    assert User.objects.filter(username="kurz").exists() is False


def test_registration_with_mismatched_confirmation_is_rejected(api):
    response = api.post(
        REGISTER,
        {
            "username": "tippfehler",
            "password": PASSWORD,
            "password_confirmation": "anders-2026",
        },
        format="json",
    )

    assert response.status_code == 400
    assert response.data["password_confirmation"] == ["Die Passwörter stimmen nicht überein."]
    assert User.objects.filter(username="tippfehler").exists() is False


def test_login_with_wrong_password_is_rejected(api):
    User.objects.create_user(username="muster", password=PASSWORD)

    response = api.post(LOGIN, {"username": "muster", "password": "falsch-2026"}, format="json")

    assert response.status_code == 400
    assert response.data["non_field_errors"] == ["Benutzername oder Passwort ist falsch."]
    assert Token.objects.filter(user__username="muster").exists() is False


def test_access_without_token_is_rejected(api):
    response = api.get(ME)

    assert response.status_code == 401


def test_me_returns_the_current_account(api):
    user = User.objects.create_user(username="muster", password=PASSWORD)
    token = Token.objects.create(user=user)

    response = api.get(ME, **auth_header(token))

    assert response.status_code == 200
    assert response.data["user"] == {"id": user.id, "username": "muster"}


def test_logout_invalidates_the_token(api):
    user = User.objects.create_user(username="muster", password=PASSWORD)
    token = Token.objects.create(user=user)

    response = api.post(LOGOUT, **auth_header(token))
    assert response.status_code == 204
    assert Token.objects.filter(user=user).exists() is False

    afterwards = api.get(ME, **auth_header(token))
    assert afterwards.status_code == 401
