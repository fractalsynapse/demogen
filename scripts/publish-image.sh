#!/usr/bin/env bash
# Authenticate first. Never substitute an untested rebuild for a main image.
set -euo pipefail
image=ghcr.io/fractalsynapse/demogen
source_tag="$image:sha-${GITHUB_SHA:?}"
target=${1:?expected latest or a release version}
[[ "$GITHUB_REPOSITORY" == fractalsynapse/demogen && "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]]

digest() {
  local description hash
  if ! description=$(docker buildx imagetools inspect "$1" 2>&1); then
    # Only a definitively missing manifest may be created. Fail closed on other errors.
    if [[ "$description" == *"$1: not found"* || "$description" == *"MANIFEST_UNKNOWN"* ]]; then
      echo missing
      return
    fi
    echo "$description" >&2
    return 1
  fi
  hash=$(awk '$1 == "Digest:" {print $2; exit}' <<< "$description")
  [[ "$hash" =~ ^sha256:[a-f0-9]{64}$ ]] || return 1
  echo "$hash"
}

if [[ "$target" == latest ]]; then
  [[ "$GITHUB_REF" == refs/heads/main ]]
  current=$(digest "$source_tag")
  if [[ "$current" == missing ]]; then
    docker tag demogen:dev "$source_tag"
    docker push "$source_tag"
  fi
  # A queued run or manual retry of an old commit must never roll latest back.
  tip=$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)
  if [[ "$GITHUB_SHA" != "$tip" ]]; then
    echo 'Main advanced. Leaving latest to the newer run.'
    exit 0
  fi
else
  [[ "$GITHUB_REF" == "refs/tags/$target" ]]
  node scripts/release-version.mjs "$target"
fi

sha=$(digest "$source_tag")
[[ "$sha" != missing ]]
docker pull "$image@$sha"
revision=$(docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$image@$sha")
[[ "$revision" == "$GITHUB_SHA" ]]
if [[ "$target" != latest ]]; then
  tested=$(docker image inspect --format '{{.Id}}' "$source_tag")
  [[ "$tested" == "$(docker image inspect --format '{{.Id}}' "$image@$sha")" ]]
  previous=$(digest "$image:$target")
  if [[ "$previous" != missing && "$previous" != "$sha" ]]; then
    echo "Refusing to replace an existing release $target" >&2
    exit 1
  fi
fi
docker buildx imagetools create --prefer-index=false --tag "$image:$target" "$image@$sha"
[[ "$(digest "$image:$target")" == "$sha" ]]
echo "Published $image:$target at $sha" | tee -a "$GITHUB_STEP_SUMMARY"
