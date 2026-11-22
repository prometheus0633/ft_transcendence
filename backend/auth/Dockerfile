# Not the -alpine variant: the protoc / protoc-gen-grpc-java binaries that Maven downloads
# for gRPC code generation are linked against glibc and cannot run on Alpine (musl).
FROM maven:3.9.9-eclipse-temurin-17 AS build

WORKDIR /workspace
COPY pom.xml .
RUN mvn dependency:go-offline -B

COPY src ./src
RUN mvn package -DskipTests -B

FROM eclipse-temurin:17-jre-alpine

WORKDIR /app
ENV JAVA_OPTS=""

RUN addgroup -S spring && adduser -S spring -G spring
COPY --from=build /workspace/target/*.jar app.jar
RUN chown spring:spring app.jar

USER spring:spring
EXPOSE 8081 9091

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
