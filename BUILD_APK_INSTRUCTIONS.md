---
description: How to build an Android APK
---

# Pre-requisites

1.  **Expo Account**: You need an account at [expo.dev](https://expo.dev).
2.  **EAS CLI**: Install the tool on your laptop:
    ```powershell
    npm install -g eas-cli
    ```
3.  **Login**:
    ```powershell
    eas login
    ```

# Configuration

1.  Run the configure command:

    ```powershell
    eas build:configure
    ```

    - Choose **Android**.
    - This creates an `eas.json` file.

2.  **Important**: Edit `eas.json` to enable APK generation.
    - Open `eas.json`.
    - Look for the `preview` section.
    - Add `"buildType": "apk"`.
    - It should look like this:
      ```json
      "preview": {
        "distribution": "internal",
        "android": {
          "buildType": "apk"
        }
      }
      ```

# Building the APK

Run this command to start the build:

```powershell
eas build -p android --profile preview
```

- This will upload your code and build it in the cloud.
- It takes about **10-15 minutes**.
- When finished, it gives you a **Download Link**.
- Open that link on your phone to install the app.
