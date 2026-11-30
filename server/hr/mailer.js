// Sends the emails HR writes to candidates (server/routes/hr.routes.js). Today every email goes to the demo mailer:
// it is recorded in the portal and nothing leaves the server.
//
// Switching to a real provider later (Resend, Amazon SES, SMTP): add an adapter with the same send() shape, choose it
// in createMailer from the environment, send from a verified company domain with Reply-To set to the HR person, and
// record the email as 'sending' before calling the provider so a failed save can't lose a delivered email. Demo
// workspaces keep using the demo mailer whatever is configured (the router passes it for them).

/**
 * send({ to, from: { name, email }, replyTo, subject, text, calendar }) resolves to the delivery record kept with the
 * email: { mode, status, provider, providerId }.
 */
export function createDemoMailer() {
  return {
    mode: 'demo',
    async send() {
      return { mode: 'demo', status: 'recorded', provider: null, providerId: null }
    }
  }
}

/** The mailer for real accounts. Only the demo mailer exists yet. */
export function createMailer() {
  return createDemoMailer()
}
