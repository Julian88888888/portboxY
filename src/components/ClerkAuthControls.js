import React from 'react';
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react';

const clerkEnabled = Boolean(process.env.REACT_APP_CLERK_PUBLISHABLE_KEY);

const buttonStyle = {
  whiteSpace: 'nowrap',
  border: 'none',
  cursor: 'pointer',
  font: 'inherit',
};

export default function ClerkAuthControls() {
  if (!clerkEnabled) return null;

  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button type="button" className="button_icon" style={buttonStyle}>
            Clerk Sign In
          </button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button type="button" className="button_icon accent_button" style={buttonStyle}>
            Clerk Sign Up
          </button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <UserButton afterSignOutUrl="/" />
      </Show>
    </>
  );
}
