"""Serializers for registration, login and the current account.

The API speaks English (``username``, ``password``); Django also works with
``username``. Error messages stay German so the frontend can show them at the
field.
"""

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

User = get_user_model()

USERNAME_TAKEN = "Dieser Benutzername ist bereits vergeben."
PASSWORD_MISMATCH = "Die Passwörter stimmen nicht überein."
LOGIN_FAILED = "Benutzername oder Passwort ist falsch."


class UserSerializer(serializers.ModelSerializer):
    """Minimal account object for auth endpoint responses."""

    class Meta:
        model = User
        fields = ("id", "username")


class RegistrationSerializer(serializers.Serializer):
    """Input for a new account. The password is checked with Django validators."""

    username = serializers.CharField(
        max_length=150,
        validators=[UnicodeUsernameValidator()],
    )
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    password_confirmation = serializers.CharField(
        write_only=True, required=False, trim_whitespace=False
    )

    def validate_username(self, value):
        # Spellings such as "Demo" next to "demo" would also confuse users.
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError(USERNAME_TAKEN)
        return value

    def validate(self, data):
        confirmation = data.get("password_confirmation")
        if confirmation is not None and confirmation != data["password"]:
            raise serializers.ValidationError({"password_confirmation": [PASSWORD_MISMATCH]})

        try:
            validate_password(data["password"], user=User(username=data["username"]))
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)}) from error

        return data

    def create(self, validated_data):
        validated_data.pop("password_confirmation", None)
        password = validated_data.pop("password")
        return User.objects.create_user(username=validated_data["username"], password=password)


class LoginSerializer(serializers.Serializer):
    """Input for login. The view checks the credentials."""

    username = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
