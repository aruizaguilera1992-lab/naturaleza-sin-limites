# create-activity-deposit
- Recovery needs the browser-held recoveryKey (hash in deposit_intents.recovery_hash); the intent id alone never returns a payment token. Why: payment tokens are bearer secrets.
