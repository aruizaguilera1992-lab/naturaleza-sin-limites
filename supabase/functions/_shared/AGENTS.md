- Dossier links are shared in the group: each person adds only their own entry via add_dossier_participant; get_activity_dossier returns only a count and submit_activity_dossier is not callable by clients. Why: anyone in the group has the link, so no one may read or overwrite others' data.

- collection_final payments acknowledge money only in webhook confirmation and CRM triggers; never reconfirm date/seats or request dossiers. Why: a confirmed private booking without a deposit has no prior paid receipt.
