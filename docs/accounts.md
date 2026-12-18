# Accounts

Sign-in is optional. Capture, identification, the library, the tree, the matcher and the encyclopedia
work with no account. An account exists for the personal things: the samples on this device and the
notebook, and for sync when sync lands. Two screens carry it: **sign in** (`signin`) and
**create an account** (`signup`), each reachable from the other and from the profile panel.

## What is stored where

- The session lives in this device's `localStorage` under `rockid.auth.v1`: access token, refresh
  token, expiry, user id, email, and the first and last names.
- The first and last names are written at sign-up into the auth user's own metadata
  (`data: { first_name, last_name }` in the sign-up call). They are read back for the profile
  greeting. There is no profiles table and no migration for one.
- The Gemini key is separate, device-only, and never leaves the browser.

## Password rules

The project enforces six characters. The create-account screen checks that itself before anything is
sent, and puts each failure under the field it belongs to: first name, last name, email shape,
password length, and the two passwords matching.

## Forgot password: what is real and what is not

The reset call is `POST /auth/v1/recover`. It answers `200` with an empty body, and it answers the
same way for an address that has no account, so the screen cannot and does not say whether the
address is registered.

Delivery is the weak part, and the screen says so in plain words. This project still uses the
built-in mailer, which sends **two messages an hour** for the whole project, so a reset email can be
slow to arrive or fail to arrive at all when that budget is spent. Two consequences are recorded
here on purpose:

- The notice under the link tells the person the email may be slow and to ask again a little later.
  It never claims the email has arrived or will arrive within any particular time.
- End-to-end delivery has **not** been verified from a mailbox this project controls. If a real
  mailbox test shows the built-in mailer does not deliver, hide the link rather than ship a dead one,
  and record that here.
