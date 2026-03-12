# Infrastructure

This folder contains Bicep templates for deploying the app to Azure App Service.

## Files

- `main.bicep`: Core infrastructure deployment (App Service, SQL, Redis, Storage, Insights)
- `main.parameters.json`: Sample parameter values for West Europe

## Deploy Manually

```powershell
az deployment group create \
  --resource-group <resource-group-name> \
  --template-file infra/main.bicep \
  --parameters @infra/main.parameters.json
```

## Notes

- Replace placeholder values in `main.parameters.json` before deployment.
- Keep secrets out of source control for production. Use Key Vault references where possible.
- `AUTO_START_POLLER` defaults to `false` in App Service to avoid duplicate polling across instances.
