# DSH-Codex Relay — 0.4.0

Auteur : shuoli-roy · Dépôt : https://github.com/shuoli-roy/dsh-codex-relay · Licence : MIT

DSH-Codex Relay exécute la CLI Linux native Codex dans WSL depuis DeepSeek Harness. Le plugin s’appelle **DSH-Codex Relay** ; dans Agent presets, le preset apparaît comme **DSH-Codex relay** (r minuscule). Il s’agit d’un plugin maintenu indépendamment, et non d’un composant officiel de DSH ou d’OpenAI.

## Installation

1. Ouvrez **Plugins → Add plugin** dans la barre latérale gauche.
2. Recommandé : ajoutez l’adresse Git épinglée à un commit complet de 40 caractères :
   `git+https://github.com/shuoli-roy/dsh-codex-relay.git#<commit complet de 40 caractères>`
   Chaque page de version du dépôt fournit l’adresse avec son SHA complet réel.
3. Vous pouvez aussi télécharger le `.tgz` depuis **Releases** et l’installer par la même entrée. Les copies Git se mettent à jour en un clic depuis la page du plugin ; les copies `.tgz` et Release doivent être mises à jour manuellement.

Avant de supprimer l’ancien paquet `dsh-codex-relay-roy` (0.3.0-roy.40), terminez les tours et les tâches de maintenance actifs et sauvegardez votre profil DSH. N’activez pas l’ancien et le nouveau paquet en même temps : tous deux enregistrent l’hôte Relay et le preset `relay-codex`. La mise à niveau ne supprime ni les fichiers de compte ni l’historique des sessions existants. Les surcharges de profil qui citent l’ancien nom de paquet ou de module peuvent devoir être corrigées pour les nouveaux noms de ligne et de module ; vérifiez-les et sauvegardez d’abord le profil. Il ne s’agit pas d’une migration de configuration en un clic garantie.

## Réglages et fonctionnalités

Ouvrez **Plugins → DSH-Codex Relay** dans la barre latérale. L’onglet **Settings** de la page du plugin contient **Account**, **Models**, **Network**, **Connection** et **Session import**, suivis du panneau **Plugin updates** et de la section **Advanced Debug**. L’action **Configure** de la ligne `relay-codex-host` ouvre la même page Relay. L’ancienne entrée Settings → réglages des plugins n’est plus utilisée.

Gérez des profils de compte Codex isolés et la connexion ; récupérez les modèles de la CLI native et choisissez le modèle, l’effort et le niveau de service ; inspectez et enregistrez explicitement les réglages de proxy pris en charge ; vérifiez l’environnement Linux et assurez la maintenance de la CLI ; puis analysez un espace de travail, examinez et importez explicitement des fils Codex. Ouvrir les réglages ou Session import ne lance ni analyse ni import.

Relay comprend aussi l’atelier (tâches, revue de fichiers, Undo protégé et activité), les livraisons d’images et de documents, ainsi que les cartes natives de questions. Les images utilisent le stockage des pièces jointes et la galerie de DSH. Certains contrôles hérités dépendent encore d’internes de l’interface du Host ; cette version ne prétend donc pas avoir éliminé tous les risques d’interface entre versions.

Pour une nouvelle session, choisissez le preset d’agent **DSH-Codex relay**. Le nom du plugin reste **DSH-Codex Relay**. Les statistiques peuvent afficher le preset comme `Dsh-Codex Relay (relay-codex)`.

## Mises à jour

La page du plugin lit les tags GitHub de ce dépôt et affiche la version actuelle et la dernière version publiée. Utilisez **Vérifier à nouveau** pour relancer la vérification. Lorsqu’une version plus récente existe et que DSH indique que cette copie provient du dépôt Git attendu, **Mettre à jour vers vX** apparaît. Le gestionnaire de plugins natif de DSH désactive brièvement le plugin, supprime l’ancienne copie, installe la spécification Git épinglée au commit et restaure la version précédente si l’installation échoue. Dans certains cas, DSH doit être redémarré ; suivez l’invite de redémarrage et attendez la fin du travail actif.

Les résultats de vérification sont mis en cache pendant environ une heure. En cas d’échec réseau ou de limite de l’API GitHub, un message s’affiche et les téléchargements Releases restent disponibles ; une vérification échouée ne prouve pas que la version installée est à jour. Pour les copies `.tgz` et Release, la page indique que la mise à jour est manuelle : téléchargez la nouvelle archive depuis **Releases** et remplacez le bundle via le gestionnaire de plugins DSH. Ne modifiez pas le profil à la main et ne supprimez pas les modules installés.

## Questions, réponses asynchrones et facturation

- Fermer ou ignorer une carte de question n’accorde jamais de permission. Les invites RPC sensibles et les demandes de secret ou d’autorisation ne doivent pas être saisies dans la carte générale ; les demandes de permission limitées à une session utilisent toujours le service d’approbation de DSH.
- Une question Codex synchrone attend sa réponse RPC correspondante. Une carte asynchrone peut recevoir une réponse pendant que le travail natif continue. Si le tour est déjà terminé, les réponses envoyées sont regroupées en un suivi DSH ordinaire une fois les cartes réglées, ce qui peut lancer un nouveau tour facturable. Les envois expirés ou non confirmés ne sont pas réessayés automatiquement ; vérifiez la session avant de renvoyer.
- Une carte asynchrone active expire 15 minutes après la fin, lors d’un nouveau tour, d’un changement de liaison, de compte ou de connexion, d’une annulation ou d’un démontage. Rouvrir l’historique ne renvoie jamais de réponse.

## Sécurité et compte

- N’utilisez qu’un environnement WSL, une CLI Linux Codex et des logiciels locaux de confiance. Les vérifications de structure du paquet ne sont pas une attestation cryptographique.
- Le profil facultatif OpenAI API est facturé séparément d’un abonnement ChatGPT et n’affiche ni quota ni solde ChatGPT. Saisissez la clé uniquement dans le champ masqué de Account. La CLI officielle sélectionnée la stocke en clair dans l’`auth.json` du profil privé dédié ; Relay ne conserve pas de second stockage d’identifiants. N’utilisez jamais un `CODEX_HOME` par défaut ou partagé pour ce profil.
- **Show full key** est une action explicite et distincte du propriétaire pour le profil API dédié. Elle s’efface lors du masquage, de la perte de focus, d’un changement d’onglet, de la fermeture des réglages, d’un changement de profil ou au bout de 30 secondes. Évitez le partage d’écran pendant qu’elle est visible et ne collez jamais de clés dans le chat ou les journaux.
- Changer de compte ou de mode, actualiser l’état, récupérer les modèles ou désactiver Relay ne vous déconnecte pas et ne supprime ni fichiers de compte ni historique. Installer Relay ne connecte pas, ne change pas le modèle par défaut et ne met pas à jour la CLI. La maintenance de la CLI exige une confirmation distincte et un environnement inactif ; les installations non prises en charge ou personnalisées doivent être mises à jour manuellement.
- Une réponse asynchrone envoyée après la fin du tour peut être facturée comme un nouveau tour. Ne saisissez aucun secret dans une réponse.

## Attribution

En amont : relay-dsh-plugin-codex v0.2.4 par yangbobo2021 et Relay contributors (MIT, Copyright (c) 2026 yangbobo2021 and Relay contributors) ; base dsh-codex-native-wsl 0.3.0-wsl.2 fournie par l’utilisateur. L’interaction des réglages réseau et la classification des sondes s’inspirent de DSH-Codex Connect (Frank Song, Apache-2.0) ; la classification de l’état de mise à jour et la comparaison de versions sont adaptées de DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). La licence MIT, NOTICE, PROVENANCE, docs/licenses et les avis d’origine des composants sont conservés. Auteur : shuoli-roy.
