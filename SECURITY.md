# Sécurité — Zion Académie (LearnSpace)

Aucune application n'est « totalement sécurisée » : ce document décrit les protections en place et ce qui reste à configurer.

## Contrôles en place (backend)
- **Authentification** : bcrypt (coût 12, rehash transparent), politique de mot de passe (≥ 10 car., maj/min/chiffre, pas de mot courant ni lié à l'e-mail/nom), JWT HS256 (`iss`/`aud`, `jti`, `token_version`), rôle et statut relus en base à chaque requête, déconnexion qui révoque le jeton, « fermer toutes les sessions », changement/réinitialisation de mot de passe invalidant les sessions.
- **Réinitialisation/vérification e-mail** : jetons aléatoires 256 bits, seule l'empreinte SHA-256 est stockée, usage unique, expiration (30 min / 48 h), réponse identique que le compte existe ou non.
- **Force brute** : verrouillage temporaire (5 échecs/15 min par e-mail, 30 par IP) + limitation de débit par route et globale.
- **Autorisations** : rôles `admin`/`teacher`/`student` contrôlés côté serveur ; propriété vérifiée (formations, cohortes, inscriptions).
- **Entrées / erreurs** : identifiants numériques validés, requêtes SQL paramétrées, JSON strict (anti `__proto__`), corps limité à 1 Mo, erreurs génériques sans détails techniques.
- **En-têtes / CORS** : helmet (CSP stricte, nosniff, no-referrer, HSTS en prod), CORS en liste blanche, `Cache-Control: no-store` sur l'API.
- **Journal de sécurité** : table `security_logs` (connexions, échecs, blocages, accès refusés, actions admin…), masquage des secrets, page admin *Paramètres → Journaux de sécurité*.

## Variables d'environnement (`Backend/.env`, jamais commité)
`JWT_SECRET` (obligatoire, ≥ 32 car. aléatoires ; le serveur refuse de démarrer sinon), `JWT_EXPIRES_IN`, `CORS_ORIGINS`, `FRONTEND_URL`, `TRUST_PROXY`, `FORCE_HTTPS`, `RATE_LIMIT_MAX`, `BCRYPT_COST`, `REQUIRE_EMAIL_VERIFICATION`, `SMTP_*`, `MAIL_FROM`, `VIDEO_SECRETS_KEY`.

## Sauvegarde et restauration
- Sauvegarde : `node Backend/scripts/backup-db.js` → `Backend/backups/learnspace-AAAAMMJJ_HHMMSS.json.gz` (dossier ignoré par git, droits 0600). Rotation manuelle ; copier hors du serveur (chiffré).
- Restauration : `node Backend/scripts/restore-db.js <fichier>` simule ; ajouter `--confirm` pour remplacer les données (transaction).
- En production, préférer `pg_dump` planifié + test de restauration régulier.

## Base de données
Script de rôle à moindre privilège : `Backend/database/security/least-privilege.sql` (non appliqué). L'application se connecte actuellement avec le superutilisateur `postgres` en développement : à changer avant la production.

## Tests
`npm run security:audit` (Backend démarré) : 109 contrôles (auth, jetons falsifiés, rôles, IDOR, injections, CORS, en-têtes, limites de débit, journaux). Les limites de débit étant en mémoire, redémarrer l'API avant de rejouer. `npm test` : tests vidéo. `npm audit` dans Backend et Frontend.

## À configurer hors du code
HTTPS (certificat, redirection) ; en-têtes CSP/HSTS/X-Frame-Options sur l'hébergeur du frontend ; SMTP ; rotation du `JWT_SECRET` et des mots de passe de démo (`Password123!`) à changer ou supprimer en production ; rôle PostgreSQL restreint ; sauvegardes externes ; pare-feu/Redis non exposé ; paiements : aucune passerelle n'existe encore (vérification serveur et signature de webhook à implémenter lors de l'intégration).
