# Azure Web App Runbook (release/azure-webapp-pilot)

This runbook applies to the branch `release/azure-webapp-pilot`.

## 1) Branch Setup

```powershell
git checkout release/azure-webapp-pilot
git push -u origin release/azure-webapp-pilot
```

## 2) Azure Variables

```powershell
$SUBSCRIPTION_ID = "<your-subscription-id>"
$LOCATION = "westeurope"
$RG = "rg-eurofins-ai-agent-we"
$PLAN = "asp-eurofins-ai-agent-we"
$APP = "app-eurofins-ai-agent-we"
$RUNTIME = "PYTHON|3.11"
```

## 3) Create App Service Resources

```powershell
az account set --subscription $SUBSCRIPTION_ID
az group create --name $RG --location $LOCATION
az appservice plan create --name $PLAN --resource-group $RG --sku S1 --is-linux
az webapp create --name $APP --resource-group $RG --plan $PLAN --runtime $RUNTIME
```

## 4) Configure Startup + Basic Settings

```powershell
az webapp config set --name $APP --resource-group $RG --startup-file "bash startup.sh"
az webapp config appsettings set --name $APP --resource-group $RG --settings SCM_DO_BUILD_DURING_DEPLOYMENT=true FLASK_DEBUG=false AUTO_START_POLLER=false
```

## 5) Set Application Settings

Set all environment variables currently used by the app:
- FLASK_SECRET_KEY
- MODEL_A_*
- MODEL_B_*
- AZURE_SEARCH_*
- AZURE_SQL_*
- ENTRA_CLIENT_ID
- ENTRA_TENANT_ID
- ENTRA_CLIENT_SECRET
- ENTRA_REDIRECT_URI (must be `https://<app-name>.azurewebsites.net/getAToken`)
- SHARED_MAILBOX
- PROCESSED_FOLDER_NAME
- MONITOR_FOLDER_NAME
- SEND_IMMEDIATELY
- POLL_INTERVAL
- REDIS_CONNECTION_STRING

Use `docs/deployment/appsettings.template.txt` as the source template when preparing the values.

## 6) Deploy from Branch

```powershell
git push origin release/azure-webapp-pilot
az webapp deployment source config-local-git --name $APP --resource-group $RG
# Use the returned git remote URL to push this branch for deployment.
```

Alternative: Configure GitHub Actions deployment from this branch.

## 7) Validate

- `/` loads UI
- `/api/entra/status` returns configured status
- `/api/graph/validate` succeeds after login
- Draft generation endpoint and stream endpoint behave correctly

## 8) Post-Go-Live Hardening

- Move session/job state to Redis-backed implementation
- Move message state from SQLite to Azure SQL
- Move quickattachments/quickoverview to Blob Storage
- Use Key Vault references for secrets
- Add deployment slot and rollback runbook
