# Installer mes fiches (environ 15 minutes)

## 1. Serveur (Supabase, gratuit)
1. Crée un compte sur supabase.com puis un projet (région en Europe).
2. SQL Editor : colle tout le contenu de `supabase.sql`, puis Run.
3. Authentication > Users > Add user : ton e-mail et un mot de passe, avec « Auto confirm user ».
4. Dans les réglages d'Authentication, désactive les nouvelles inscriptions (« Allow new users to sign up »).
5. Récupère la « Project URL » et la clé « publishable » (ou « anon ») et colle-les dans `config.js` :
   window.CONFIG={url:"https://xxxx.supabase.co",key:"..."};
   N'utilise JAMAIS la clé « secret » ou « service_role ».

## 2. Mise en ligne (GitHub Pages, gratuit)
1. Crée un compte sur github.com puis un dépôt public `fiches`.
2. « Add file > Upload files » : dépose tous les fichiers de ce dossier (sauf `sauvegarde.json`, qui contient tes fiches).
3. Settings > Pages : « Deploy from a branch », branche main, dossier / (root).
4. Ton adresse : https://TON-PSEUDO.github.io/fiches/

## 3. Installation
- PC (Chrome ou Edge) : ouvre l'adresse, puis l'icône d'installation dans la barre d'adresse.
- iPhone (Safari) : ouvre l'adresse, Partager > Sur l'écran d'accueil. Ouvre ensuite l'app depuis cette icône.

## 4. Tes fiches
Connecte-toi (en bas de l'écran), puis « Importer une sauvegarde » avec `sauvegarde.json`. Une seule fois, sur un seul appareil.

## À savoir
- Un projet Supabase gratuit peu utilisé pendant 7 jours est mis en pause : bouton « Resume project » sur supabase.com. Tes fiches restent utilisables sur l'appareil entre-temps.
- Fais un « Exporter » de temps en temps : c'est ta copie de secours.
