import java.sql.*;
import java.net.*;
import java.nio.file.*;
import java.util.Properties;

public class RenderJdbcTest {

    public static void main(String[] args) {

        System.out.println("=== RENDER JDBC DIAGNOSTIC ===");

        try {
            String url = System.getenv("DB_URL");
            String username = System.getenv("DB_MIGRATION_USERNAME");
            String password = System.getenv("DB_MIGRATION_PASSWORD");

            String host = "aws-0-ap-southeast-1.pooler.supabase.com";
            Path certificate = Path.of("/etc/secrets/prod-ca-2021.crt");

            System.out.println("Java version: " + System.getProperty("java.version"));
            System.out.println("Architecture: " + System.getProperty("os.arch"));

            System.out.println("CA exists: " + Files.exists(certificate));
            System.out.println("CA readable: " + Files.isReadable(certificate));

            if (Files.isReadable(certificate)) {
                System.out.println("CA size: " + Files.size(certificate));
            }

            System.out.println("DB_URL configured: " + (url != null));
            System.out.println("Migration username configured: " + (username != null));
            System.out.println("Migration password configured: " + (password != null));

            if (url == null || username == null || password == null) {
                throw new IllegalStateException("Missing database configuration");
            }

            if (!url.contains("sslmode=verify-full")) {
                throw new IllegalStateException("SSL verification is not configured");
            }

            if (!Files.isReadable(certificate)) {
                throw new IllegalStateException("CA certificate is not readable");
            }

            System.out.println("=== DNS RESOLUTION ===");

            for (InetAddress address : InetAddress.getAllByName(host)) {
                System.out.println(address.getHostAddress());
            }

            System.out.println("=== JDBC CONNECTION ===");

            Properties properties = new Properties();
            properties.setProperty("user", username);
            properties.setProperty("password", password);
            properties.setProperty("connectTimeout", "15");
            properties.setProperty("socketTimeout", "15");

            Class.forName("org.postgresql.Driver");

            try (Connection connection =
                     DriverManager.getConnection(url, properties)) {

                System.out.println("SUCCESS: JDBC connection established");

                try (Statement statement = connection.createStatement();
                     ResultSet result = statement.executeQuery("SELECT 1")) {

                    if (result.next()) {
                        System.out.println("Query result: " + result.getInt(1));
                    }
                }
            }

            System.out.println("=== DIAGNOSTIC PASSED ===");

        } catch (Exception exception) {

            System.err.println("=== DIAGNOSTIC FAILED ===");
            exception.printStackTrace();
            System.exit(1);
        }
    }
}
