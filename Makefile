Name = ft_transcendence

COMPOSE = docker compose



all: up

up:
	$(COMPOSE) up -d

down:
	$(COMPOSE) down

build:
	$(COMPOSE) build

rebuild:
	$(COMPOSE) build --no-cache

restart:
	$(COMPOSE) down
	$(COMPOSE) up -d

logs:
	$(COMPOSE) logs -f

ps:
	$(COMPOSE) ps

# Take a backup now instead of waiting for the daily cycle.
backup:
	$(COMPOSE) run --rm backup --once

status:
	curl -ks https://localhost:4430/status/api/status

up-d:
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