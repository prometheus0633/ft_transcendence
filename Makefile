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

.PHONY: all up down build rebuild restart logs ps \
        up-d down-v clean fclean re