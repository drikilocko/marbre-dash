# Artech Marbrerie — Construire l'installateur Windows (.exe) et l'application Android

> Procédure rédigée par l'agent A4. Elle part du dépôt tel qu'il est livré (Tauri 2, identifiant
> `com.artech.marbrerie`, cible NSIS) sur un poste **Windows 10/11 64 bits**.
> Toutes les commandes se lancent dans **PowerShell**, à la racine du projet (`marbre/`).

---

## 0. Ce qu'il faut savoir avant de commencer

| Sortie | Commande | Résultat |
|---|---|---|
| Installateur Windows | `pnpm tauri:build` | `src-tauri/target/release/bundle/nsis/Artech Marbrerie_0.1.0_x64-setup.exe` |
| Application Android | `pnpm tauri android build` | `src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk` (+ `.aab`) |
| iOS | `pnpm tauri ios build` | nécessite un Mac + Xcode (hors périmètre de ce poste) |

- Le front (React) est le même pour le PC et le téléphone ; seule la coque native change.
- Les données partagées entre le PC et les téléphones passent par **Supabase** (section 5).
  Sans `.env`, l'application démarre en **mode local** (données de démonstration, non synchronisées).
- Sur téléphone, la vue **Terrain** (`/terrain`) est l'écran d'accueil conseillé : chantiers du jour,
  photo, PV signé au doigt, pointage.

---

## 1. Installer les outils (une seule fois par poste)

### 1.1 Node.js et pnpm

```powershell
winget install OpenJS.NodeJS.LTS        # Node 20 ou plus
corepack enable                          # active pnpm (version figée dans package.json)
pnpm install
```

### 1.2 Microsoft C++ Build Tools (MSVC)

Rust sous Windows a besoin du compilateur et de l'éditeur de liens de Microsoft.

```powershell
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Vérifier dans *Visual Studio Installer* que la charge de travail
**« Développement Desktop en C++ »** est cochée, avec **MSVC v143** et le **SDK Windows 10/11**.

### 1.3 WebView2

Déjà présent sur Windows 11 et sur Windows 10 à jour. L'installateur NSIS est configuré
(`webviewInstallMode: downloadBootstrapper`) pour l'installer automatiquement chez le client s'il manque.

### 1.4 Rust

```powershell
winget install Rustlang.Rustup
# Fermer puis rouvrir PowerShell, puis :
rustup default stable-msvc
rustc --version    # doit afficher 1.77.2 ou plus récent (voir rust-version dans src-tauri/Cargo.toml)
```

### 1.5 Vérification

```powershell
pnpm tauri info
```

Toutes les lignes `rustc`, `cargo`, `WebView2`, `MSVC` doivent être marquées ✔.

---

## 2. Générer l'installateur Windows (.exe)

### 2.1 Icônes

Les icônes existent déjà dans `src-tauri/icons`. Pour les régénérer depuis un nouveau logo :

```powershell
pnpm tauri icon public/logo.svg -o src-tauri/icons
```

### 2.2 Variables d'environnement

Créer `.env` à la racine (voir section 5) **avant** le build : Vite intègre les variables `VITE_*`
dans l'application au moment de la compilation.

### 2.3 Build

```powershell
pnpm typecheck; if ($?) { pnpm lint }; if ($?) { pnpm test }
pnpm tauri:build
```

`tauri build` lance d'abord `pnpm build` (`beforeBuildCommand`), puis compile le Rust en release
et produit l'installateur NSIS :

```
src-tauri\target\release\bundle\nsis\Artech Marbrerie_0.1.0_x64-setup.exe
```

Le premier build Rust prend 5 à 15 minutes (téléchargement et compilation des dépendances) ;
les suivants environ 1 minute.

L'installateur est configuré en `installMode: currentUser` (pas besoin de droits administrateur),
en français, avec raccourci dans le menu Démarrer.

### 2.4 Mettre à jour le numéro de version

Changer **les deux** à l'identique avant chaque version :
- `package.json` → `"version"`
- `src-tauri/tauri.conf.json` → `"version"` (et `src-tauri/Cargo.toml` → `version`)

---

## 3. Signature de l'exécutable (recommandé)

Sans signature, Windows SmartScreen affiche « Éditeur inconnu ».

1. Acheter un certificat de signature de code (OV ou EV) au nom d'Artech Marbrerie
   (Sectigo, DigiCert, Certum…). Un certificat EV supprime l'avertissement SmartScreen dès le premier jour.
2. Importer le certificat `.pfx` dans le magasin Windows de l'utilisateur, puis relever son empreinte :

   ```powershell
   Get-ChildItem Cert:\CurrentUser\My | Format-List Subject, Thumbprint
   ```

3. Ajouter dans `src-tauri/tauri.conf.json`, section `bundle.windows` :

   ```json
   "certificateThumbprint": "EMPREINTE_SANS_ESPACES",
   "digestAlgorithm": "sha256",
   "timestampUrl": "http://timestamp.digicert.com"
   ```

4. Relancer `pnpm tauri:build` : l'installateur et l'exécutable sont signés automatiquement
   (`signtool` des Windows SDK).

Pour un certificat sur jeton matériel ou dans un HSM cloud, utiliser à la place
`"signCommand": "…"` (voir la documentation Tauri « Windows Code Signing »).

---

## 4. Mises à jour automatiques (tauri-plugin-updater)

### 4.1 Clés de signature des mises à jour (différentes du certificat Windows)

```powershell
pnpm tauri signer generate -w "$env:USERPROFILE\.tauri\artech.key"
```

- Garder `artech.key` et son mot de passe **hors du dépôt** (coffre-fort de l'entreprise).
- Copier la **clé publique** affichée dans `tauri.conf.json` (section 4.3).

### 4.2 Build signé pour l'updater

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.tauri\artech.key" -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "mot-de-passe"
pnpm tauri:build
```

Le dossier `bundle/nsis/` contient alors aussi `…-setup.exe.sig`.

### 4.3 Configuration

Dans `tauri.conf.json` :

```json
"bundle": { "createUpdaterArtifacts": true, … },
"plugins": {
  "updater": {
    "pubkey": "CLÉ_PUBLIQUE",
    "endpoints": ["https://<projet>.supabase.co/storage/v1/object/public/releases/latest.json"],
    "windows": { "installMode": "passive" }
  }
}
```

### 4.4 Publier une version

Déposer dans un bucket Supabase Storage **public** `releases` :
- l'installateur `Artech Marbrerie_X.Y.Z_x64-setup.exe` ;
- un fichier `latest.json` :

```json
{
  "version": "0.2.0",
  "notes": "Nouveautés de la version",
  "pub_date": "2027-01-15T08:00:00Z",
  "platforms": {
    "windows-x86_64": {
      "signature": "CONTENU_DU_FICHIER_.sig",
      "url": "https://<projet>.supabase.co/storage/v1/object/public/releases/Artech%20Marbrerie_0.2.0_x64-setup.exe"
    }
  }
}
```

Au démarrage, l'application compare sa version à `latest.json`, télécharge, vérifie la signature et installe.
(Le code front qui appelle `check()` / `downloadAndInstall()` est à brancher par la fondation : voir section 7.)

---

## 5. Brancher Supabase (PC et téléphones synchronisés)

1. Créer le projet sur <https://supabase.com> (région la plus proche : `eu-west`).
2. Appliquer le schéma, dans l'ordre :

   ```powershell
   pnpm dlx supabase login
   pnpm dlx supabase link --project-ref <ref-du-projet>
   pnpm dlx supabase db push        # applique supabase/migrations/*.sql
   ```

   (ou coller `supabase/migrations/*.sql` dans l'éditeur SQL, dans l'ordre des noms de fichiers.)
3. *Développement uniquement* : charger `supabase/seed.sql` pour les données de démonstration.
4. Créer les comptes dans *Authentication → Users* avec les métadonnées
   `{"role": "admin" | "comptable" | "secretaire", "full_name": "…"}`.
5. Créer à la racine du projet un fichier `.env` (jamais commité) :

   ```dotenv
   VITE_SUPABASE_URL=https://<ref-du-projet>.supabase.co
   VITE_SUPABASE_ANON_KEY=<clé anon publique>
   # VITE_DATA_MODE=supabase   # pour forcer le mode
   ```

   La clé **anon** est publique par conception : la sécurité repose sur la RLS. Ne jamais mettre
   la clé `service_role` dans `.env`.
6. Rebuilder : `pnpm tauri:build` (Windows) et `pnpm tauri android build` (Android).
   Les deux applications utilisent le même `.env`, donc la même base.
7. La CSP de `tauri.conf.json` autorise déjà `https://*.supabase.co` et `wss://*.supabase.co`.

### 5.1 Stockage des photos et signatures

Aujourd'hui, les photos de chantier, justificatifs de dépenses et signatures de PV sont réduits
(1600 px, JPEG) et stockés en **data URL** dans `documents.storage_path` / `installations.signature_path`.
Cela fonctionne hors ligne et en mode local. En production avec Supabase, il est recommandé de :
- créer un bucket **privé** `documents` (politiques RLS calquées sur `documents.*`) ;
- faire envoyer le fichier dans le bucket par le cœur partagé et ne garder que le chemin dans `storage_path`
  (voir section 7, besoin n° 3).

---

## 6. Application Android

### 6.1 Outils

```powershell
winget install EclipseAdoptium.Temurin.17.JDK
winget install Google.AndroidStudio
```

Dans Android Studio → *SDK Manager* : installer **Android SDK Platform 34**, **Build-Tools**,
**Platform-Tools**, **NDK (Side by side)** et **Android SDK Command-line Tools**.

```powershell
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Eclipse Adoptium\jdk-17.0.x-hotspot", "User")
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
$ndk = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\ndk" | Sort-Object Name -Descending | Select-Object -First 1
[Environment]::SetEnvironmentVariable("NDK_HOME", $ndk.FullName, "User")
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

Rouvrir PowerShell après ces commandes.

### 6.2 Initialiser le projet Android (une fois)

```powershell
pnpm tauri android init
```

Cela crée `src-tauri/gen/android/` (projet Gradle). Les icônes Android existent déjà dans
`src-tauri/icons/android`.

### 6.3 Tester sur un téléphone

Activer le *Débogage USB* sur le téléphone, le brancher, puis :

```powershell
adb devices                     # le téléphone doit apparaître en « device »
pnpm tauri android dev          # rechargement à chaud sur le téléphone
```

Le serveur Vite doit être joignable par le téléphone : Tauri renseigne `TAURI_DEV_HOST`
(déjà pris en compte dans `vite.config.ts`).

### 6.4 Build de production et signature

```powershell
pnpm tauri android build                 # APK universel + AAB
pnpm tauri android build --apk --split-per-abi   # APK plus légers par architecture
```

Signer l'APK/AAB avec un keystore propre à Artech :

```powershell
keytool -genkey -v -keystore artech-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias artech
```

puis, dans `src-tauri/gen/android/keystore.properties` (hors dépôt) :

```properties
storeFile=C:/chemin/artech-release.jks
storePassword=…
keyAlias=artech
keyPassword=…
```

et la configuration `signingConfigs.release` dans `src-tauri/gen/android/app/build.gradle.kts`
(modèle dans la documentation Tauri « Android Code Signing »).
Distribution : installation directe de l'APK sur les téléphones de l'équipe, ou Google Play (AAB).

### 6.5 Permissions Android utiles

À ajouter dans `src-tauri/gen/android/app/src/main/AndroidManifest.xml` après `android init` :

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
```

La prise de photo de la vue Terrain passe par `<input type="file" accept="image/*" capture="environment">`,
qui ouvre l'appareil photo natif du téléphone via la WebView.

---

## 7. Modifications de `src-tauri/` et du cœur à prévoir (non faites par A4)

A4 n'a **rien modifié** dans `src-tauri/` ni dans la configuration (règle de travail parallèle).
Voici la liste exacte à appliquer par la fondation, dans cet ordre :

### 7.1 Plugins Rust

```powershell
pnpm tauri add sql              # + feature sqlite
pnpm tauri add updater
pnpm tauri add process          # relance après mise à jour
pnpm tauri add barcode-scanner  # mobile uniquement (QR des tranches, pointage)
pnpm tauri add dialog           # « Enregistrer sous » pour les exports CSV/Excel
pnpm tauri add fs               # écriture des exports et des sauvegardes
```

`tauri add` modifie `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs` et `package.json`
(`@tauri-apps/plugin-*`). Points de vigilance :

- **sql** : `tauri-plugin-sql = { version = "2", features = ["sqlite"] }` ; migrations SQLite
  dérivées de `src/domain` (même générateur que pour Supabase) ; base `sqlite:artech.db`
  en mode WAL (`PRAGMA journal_mode=WAL`).
- **updater** : n'enregistrer le plugin que sur desktop :

  ```rust
  #[cfg(desktop)]
  app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
  ```

- **barcode-scanner** : n'enregistrer que sur mobile (`#[cfg(mobile)]`).

### 7.2 Capabilities

Remplacer `src-tauri/capabilities/default.json` par deux fichiers minimaux :

`desktop.json`

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "desktop",
  "platforms": ["windows", "macOS", "linux"],
  "windows": ["main"],
  "permissions": [
    "core:default",
    "opener:default",
    "sql:default", "sql:allow-execute",
    "updater:default",
    "process:allow-restart",
    "dialog:allow-save",
    "fs:allow-write-file"
  ]
}
```

`mobile.json`

```json
{
  "$schema": "../gen/schemas/mobile-schema.json",
  "identifier": "mobile",
  "platforms": ["android", "iOS"],
  "windows": ["main"],
  "permissions": [
    "core:default",
    "opener:default",
    "sql:default", "sql:allow-execute",
    "barcode-scanner:allow-scan",
    "barcode-scanner:allow-cancel",
    "barcode-scanner:allow-request-permissions",
    "barcode-scanner:allow-check-permissions"
  ]
}
```

Restreindre `fs:allow-write-file` à `$DOWNLOAD/**` et `$DOCUMENT/**` via un scope.

### 7.3 `tauri.conf.json`

- `bundle.createUpdaterArtifacts: true` et la section `plugins.updater` (section 4.3) ;
- `bundle.windows.certificateThumbprint`, `digestAlgorithm`, `timestampUrl` (section 3) ;
- CSP : ajouter `https://*.supabase.co` à `img-src` est déjà fait ; ajouter
  `https://www.google.com` n'est **pas** nécessaire (le lien « Itinéraire » de la vue Terrain doit
  être ouvert via `@tauri-apps/plugin-opener` : `openUrl(url)`, voir besoin n° 5).

### 7.4 Besoins côté front (cœur partagé)

1. **Mises à jour** : composant au démarrage (`@tauri-apps/plugin-updater` → `check()` puis
   `downloadAndInstall()` et `relaunch()`), affiché dans *Paramètres*.
2. **Cache SQLite hors ligne + file de synchronisation** derrière l'interface `Repository`
   (adaptateur `SqliteRepository` + synchronisation Supabase).
3. **Upload Supabase Storage** pour `documents.storage_path` et `installations.signature_path`
   (aujourd'hui en data URL) et URL signées à l'affichage.
4. **Exports** : dans Tauri, remplacer le téléchargement par lien (`<a download>`) par
   `dialog.save()` + `fs.writeFile()` pour `exportToExcel` (`src/lib/export.ts`) et l'export CSV
   comptable.
5. **Liens externes** (`tel:`, Google Maps) : passer par `openUrl()` du plugin opener dans Tauri.

---

## 8. Dépannage

| Symptôme | Cause probable / solution |
|---|---|
| `error: linker 'link.exe' not found` | MSVC Build Tools absents (étape 1.2) ou `rustup default stable-msvc` non fait |
| `failed to bundle project: … NSIS` | Relancer : Tauri télécharge NSIS au premier build (connexion Internet requise) |
| Écran blanc dans l'exe | Lancer `pnpm build` seul pour voir l'erreur TypeScript / Vite ; vérifier `frontendDist: ../dist` |
| L'exe démarre en « mode local » | `.env` absent au moment du build : le créer puis rebuilder |
| `NDK_HOME not set` | Section 6.1 ; rouvrir PowerShell |
| Téléphone « unauthorized » dans `adb devices` | Déverrouiller le téléphone et accepter la clé de débogage USB |
| SmartScreen bloque l'installateur | Signer l'exe (section 3) ; avec un certificat OV, la réputation s'acquiert en quelques semaines |
