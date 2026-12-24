import type { Demo } from '../../site/demo'
import { PasswordField } from '.'

// Length only, to keep the demo short. Use a real estimator in an app.
const strength = (password: string) => Math.min(1, password.length / 16)

function PasswordFieldDemo() {
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <PasswordField label="Password" name="password" />
      <PasswordField
        label="New password"
        autoComplete="new-password"
        strength={strength}
        description="Longer is better than stranger."
        required
      />
      <PasswordField label="Old password" error="That is not the current password." />
      <PasswordField label="Set by your company sign-in" disabled />
    </div>
  )
}

export default {
  title: 'Password field',
  order: 19.7,
  note: 'It can be shown, and hides itself again on submit. While you type, the wire is lit as far as the password is strong.',
  code: '<PasswordField label="New password" autoComplete="new-password" strength={score} />',
  Demo: PasswordFieldDemo,
} satisfies Demo
