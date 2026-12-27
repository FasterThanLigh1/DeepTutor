# make run dev  - start backend + frontend with the dev server
# make run      - start the production version

DEEPTUTOR := .venv/bin/deeptutor

.PHONY: run dev

run:
	$(DEEPTUTOR) start $(if $(filter dev,$(MAKECMDGOALS)),--dev)

# In "make run dev", "dev" only switches on --dev for the run target.
# On its own, "make dev" does the same as "make run dev".
dev:
	@$(if $(filter run,$(MAKECMDGOALS)),:,$(DEEPTUTOR) start --dev)
