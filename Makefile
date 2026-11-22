Name = ft_transcendence

COMPOSE = docker compose



all: up

.env:
	cp .env.example .env
	sh infrastructure/scripts/init-env.sh .env
	@echo "Created .env from .env.example with random secrets (see .env for the Grafana, Kibana and Mailpit logins)."

up: .env
	$(COMPOSE) up -d

down:
	$(COMPOSE) down

build: .env
	$(COMPOSE) build

rebuild:
	$(COMPOSE) build --no-cache

restart: .env
	$(COMPOSE) down
	$(COMPOSE) up -d

logs:
	$(COMPOSE) logs -f

ps:
	$(COMPOSE) ps

backup:
	$(COMPOSE) run --rm backup --once

status:
	curl -ks https://localhost:4430/status/api/status

up-d: .env
	$(COMPOSE) up -d --build

down-v:
	$(COMPOSE) down -v

clean:
	$(COMPOSE) down --remove-orphans

fclean:
	$(COMPOSE) down -v --remove-orphans
	docker system prune -f

re: fclean all

.PHONY: all up down build rebuild restart logs ps backup status \
        up-d down-v clean fclean re