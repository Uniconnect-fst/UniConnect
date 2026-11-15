# Contribuer a UniConnect

- `main` est protegee : on ne pousse jamais dessus directement apres le socle initial.
- **Une branche par US** : `feat/<nom>-us<NN>-<sujet>` (ex. `feat/abidi-us03-annuaire`).
  Branche d'integration de la V1 de chacun : `feat/<nom>-v1`.
- Ouvrir une Pull Request vers `main`, **revue croisee obligatoire** avant fusion, CI verte.
- Commits en francais ou anglais, imperatif court (`feat: ...`, `fix: ...`, `test: ...`, `docs: ...`).
- Les regles de permissions et les validations vivent dans `packages/shared` : ne pas les dupliquer.
- Dates stockees en UTC (`timestamptz`), affichees en `Africa/Tunis`.
- Ne jamais commiter `.env` ni de cle (`service_role`, `sk_...`).