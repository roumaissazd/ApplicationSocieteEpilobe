# Lance le service IA en local (http://127.0.0.1:8001). Nécessite le fichier .env (voir .env.example).
Set-Location $PSScriptRoot
Get-Content .env | Where-Object { $_ -match '^\s*[^#]\S+=' } | ForEach-Object {
    $nom, $valeur = $_ -split '=', 2
    Set-Item -Path "Env:$($nom.Trim())" -Value $valeur.Trim()
}
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
