{{/*
Names and labels. Every template takes the calling chart's root context.
*/}}

{{- define "container.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "container.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "container.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "container.selectorLabels" -}}
app.kubernetes.io/name: {{ include "container.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{- define "container.labels" -}}
helm.sh/chart: {{ include "container.chart" . }}
{{ include "container.selectorLabels" . }}
app.kubernetes.io/version: {{ include "container.imageTag" . | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- with .Values.commonLabels }}
{{ toYaml . }}
{{- end }}
{{- end }}

{{- define "container.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "container.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{- define "container.imageTag" -}}
{{- .Values.image.tag | default .Chart.AppVersion | toString }}
{{- end }}

{{/* repository:tag, or repository@digest when a digest is set. */}}
{{- define "container.image" -}}
{{- $registry := .Values.image.registry | default "" }}
{{- $repository := ternary .Values.image.repository (printf "%s/%s" $registry .Values.image.repository) (empty $registry) }}
{{- if .Values.image.digest }}
{{- printf "%s@%s" $repository .Values.image.digest }}
{{- else }}
{{- printf "%s:%s" $repository (include "container.imageTag" .) }}
{{- end }}
{{- end }}

{{/* Port number of a named entry in .Values.ports. Args: (list $ "http") */}}
{{- define "container.portNumber" -}}
{{- $root := index . 0 }}
{{- $name := index . 1 }}
{{- $found := "" }}
{{- range $root.Values.ports }}
{{- if eq .name $name }}
{{- $found = (default .containerPort .servicePort) }}
{{- end }}
{{- end }}
{{- required (printf "no port named %q in .Values.ports" $name) $found }}
{{- end }}
