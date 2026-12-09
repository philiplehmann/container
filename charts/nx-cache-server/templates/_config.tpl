{{- define "nx-cache-server.config" -}}
{{- $port := include "container.portNumber" (list . "http") | int }}
{{- toYaml (merge (dict "port" $port) (deepCopy .Values.config)) }}
{{- end }}
