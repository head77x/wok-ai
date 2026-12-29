#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STACK="${STACK_NAME:-wok-ai}"
REGION="${AWS_REGION:-ap-northeast-2}"
SECRET="${AUTH_SECRET:-$(openssl rand -hex 24)}"

cd "$ROOT"
npm install
npm run build

if ! command -v sam >/dev/null 2>&1; then
  echo "AWS SAM CLI is required: https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html"
  exit 1
fi

sam deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK" \
  --region "$REGION" \
  --capabilities CAPABILITY_IAM \
  --resolve-s3 \
  --no-confirm-changeset \
  --no-fail-on-empty-changeset \
  --parameter-overrides "AuthSecret=${SECRET}"

WEB_BUCKET="$(aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" --query "Stacks[0].Outputs[?OutputKey=='WebBucketName'].OutputValue" --output text)"
WEB_URL="$(aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" --query "Stacks[0].Outputs[?OutputKey=='WebUrl'].OutputValue" --output text)"

aws s3 cp apps/wok/dist/wok.html "s3://${WEB_BUCKET}/index.html" --region "$REGION" --content-type "text/html; charset=utf-8"
aws s3 cp apps/wok/dist/wok.html "s3://${WEB_BUCKET}/wok.html" --region "$REGION" --content-type "text/html; charset=utf-8"

echo
echo "Wok.AI deployed."
echo "Web: https://${WEB_URL}"
echo "Demo workspace: 데모 워크스페이스 둘러보기 (jimin@hanbit.wok)"
echo "OTP mail uses SES from ${SES_FROM_EMAIL:-Wok.AI <noreply@oxcorp.ninja>}"
echo "Change AUTH_SECRET after the first deploy if you used the generated value."
