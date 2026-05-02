# ═══════════════════════════════════════════════════
# Sentinel — Enterprise AWS Infrastructure
# ═══════════════════════════════════════════════════

terraform {
  required_version = ">= 1.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  backend "s3" {
    bucket         = "sentinel-terraform-state"
    key            = "prod/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "terraform-locks"
  }
}

provider "aws" {
  region = "us-east-1"

  default_tags {
    tags = {
      Environment = "production"
      Project     = "Sentinel"
      ManagedBy   = "Terraform"
    }
  }
}

# VPC Configuration
resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "sentinel-vpc"
  }
}

# Public Subnets (2 AZs)
resource "aws_subnet" "public_1a" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.1.0/24"
  availability_zone       = "us-east-1a"
  map_public_ip_on_launch = true
}

resource "aws_subnet" "public_1b" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.2.0/24"
  availability_zone       = "us-east-1b"
  map_public_ip_on_launch = true
}

# Private Subnets (2 AZs)
resource "aws_subnet" "private_1a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.10.0/24"
  availability_zone = "us-east-1a"
}

resource "aws_subnet" "private_1b" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.11.0/24"
  availability_zone = "us-east-1b"
}

# RDS PostgreSQL Database Cluster
resource "aws_rds_cluster" "main" {
  cluster_identifier      = "sentinel-db"
  engine                  = "aurora-postgresql"
  engine_version          = "15.3"
  database_name           = "sentinel"
  master_username         = "sentinel_admin"
  master_password         = "sentinel_secure_password"
  backup_retention_period = 30
  preferred_backup_window = "03:00-04:00"

  storage_encrypted            = true
  enabled_cloudwatch_logs_exports = ["postgresql"]

  skip_final_snapshot = true

  tags = {
    Name = "sentinel-aurora-db"
  }
}

# ECS Cluster
resource "aws_ecs_cluster" "main" {
  name = "sentinel-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }

  tags = {
    Name = "sentinel-ecs-cluster"
  }
}
