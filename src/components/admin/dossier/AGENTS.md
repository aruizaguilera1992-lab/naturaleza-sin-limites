# Dossier preparation
- Public outings use one event_dossiers row per event, managed through DossierPanel globalEvent; private bookings keep activity_dossiers. Why: one group link collects everyone without assigning submissions to a customer.
- Shared-token RPCs return only content and counts, never participant data; individual submissions append under a row lock. Why: protects other participants and concurrent entries.
