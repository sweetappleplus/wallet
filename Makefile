###############################
# Common defaults/definitions #
###############################

# Checks two given strings for equality.
eq = $(if $(or $(1),$(2)),$(and $(findstring $(1),$(2)),\
                                $(findstring $(2),$(1))),1)

GRAPHQL_URL ?= http://localhost:3000/graphql




###########
# Aliases #
###########

down: docker.down


up: docker.up


logs: docker.logs


query: graphql.user


test: npm.test


e2e: npm.e2e


lint: npm.lint




###################
# Docker commands #
###################

# Stop Docker Compose environment and remove all related containers.
#
# Usage:
#	make docker.down

docker.down:
	-docker compose down --rmi=local -v --remove-orphans


# Run Docker Compose environment: database, one-shot migration job,
# two application replicas and nginx in front of them on port 3000.
#
# Usage:
#	make docker.up [( [background=no]
#	                | background=yes [log=(no|yes)] )]

docker.up: docker.down
	docker compose up --build \
		$(if $(call eq,$(background),yes),-d,--abort-on-container-failure)
ifeq ($(background),yes)
ifeq ($(log),yes)
	docker compose logs -f
endif
endif


# Follow logs of the running environment.
#
# Usage:
#	make docker.logs [service=(app|nginx|db|migrate)]

docker.logs:
	docker compose logs -f $(service)




####################
# GraphQL commands #
####################

# Run the README `Query.user` query against the running environment.
#
# Usage:
#	make graphql.user [name=Alice] [url=http://localhost:3000/graphql]

graphql.user:
	GRAPHQL_URL=$(or $(url),$(GRAPHQL_URL)) node scripts/user-query.mjs $(or $(name),Alice)




################
# npm commands #
################

# Run unit tests.
#
# Usage:
#	make npm.test

npm.test:
	npm test


# Run end-to-end tests against the running environment (`make up background=yes`).
#
# Usage:
#	make npm.e2e [url=http://localhost:3000/graphql] [replicas=2]

npm.e2e:
	GRAPHQL_URL=$(or $(url),$(GRAPHQL_URL)) EXPECT_REPLICAS=$(or $(replicas),2) \
		npm run test:e2e


# Lint and type-check sources.
#
# Usage:
#	make npm.lint

npm.lint:
	npm run lint
	npm run typecheck




##################
# .PHONY section #
##################

.PHONY: down up logs query test e2e lint \
        docker.down docker.up docker.logs \
        graphql.user \
        npm.test npm.e2e npm.lint
