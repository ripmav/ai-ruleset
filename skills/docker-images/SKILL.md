---
name: docker-images
description: Rules for writing, bumping, building and testing Dockerfiles and container images - build and run before committing, latest base image versions, multi-stage builds that copy into a scratch image, Alpine as base. Use when creating, editing or reviewing a Dockerfile or container image, bumping base image versions, setting up multi-stage builds, choosing scratch or Alpine images, or running `docker build` / `docker run` before committing.
---

# Dockerfiles

**Always build and test Docker images before committing.** Use the following commands:

```bash
# Build the Docker image
docker build -t your-image-name .

# Run the Docker container
docker run -it your-image-name
```

- Always check bumped versions in Dockerfiles and update them to the latest version
- When the Go version in `go.mod` is bumped, follow the "Bumping the Go version" section of the `go-precommit` skill (including the `golang:X` image and its digest pin).
- Build and test Docker images before committing
- This applies to all agents and subagents
- Always use build step(s) to build the image and (if possible) copy and run into scratch image
- Use Alpine Linux as base image if possible
