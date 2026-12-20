using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AlRafaApi.Migrations
{
    /// <inheritdoc />
    public partial class AddUserActivityTrackingAndPrivacy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "last_active_at",
                table: "Users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "last_browser",
                table: "Users",
                type: "character varying(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "last_seen_at",
                table: "Users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "last_session_id",
                table: "Users",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "last_active_at",
                table: "Customers",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "last_browser",
                table: "Customers",
                type: "character varying(80)",
                maxLength: 80,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "last_active_at",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "last_browser",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "last_seen_at",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "last_session_id",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "last_active_at",
                table: "Customers");

            migrationBuilder.DropColumn(
                name: "last_browser",
                table: "Customers");
        }
    }
}
