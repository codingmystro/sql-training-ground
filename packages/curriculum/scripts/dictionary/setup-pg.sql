CREATE TABLE teams (team VARCHAR(20) PRIMARY KEY, city VARCHAR(20));
INSERT INTO teams VALUES ('Red','Hanoi'),('Blue','Hue'),('Green','Da Nang');
CREATE TABLE players (player_id INT PRIMARY KEY, name VARCHAR(20), team VARCHAR(20), pts INT, joined_on DATE);
INSERT INTO players VALUES
 (1,'Ann','Red',90,'2024-01-15'),(2,'Bo','Red',90,'2024-02-03'),(3,'Cy','Red',70,'2024-02-20'),
 (4,'Di','Blue',80,'2024-03-01'),(5,'Ed','Blue',NULL,'2024-03-15'),(6,'Flo',NULL,60,'2024-03-31');
CREATE TABLE orders (order_id INT PRIMARY KEY, customer VARCHAR(20), amount DECIMAL(8,2), status VARCHAR(20), ordered_at TIMESTAMP);
INSERT INTO orders VALUES
 (101,'Ann',25.50,'completed','2024-01-05 09:15:00'),(102,'Ann',40.00,'completed','2024-01-20 18:30:00'),
 (103,'Bo',NULL,'cancelled','2024-01-21 11:00:00'),(104,'Cy',12.25,'completed','2024-02-02 08:05:00'),
 (105,'Bo',60.00,'pending','2024-02-14 20:45:00'),(106,'Di',33.00,'completed','2024-02-29 23:59:59');
CREATE TABLE staff (staff_id INT PRIMARY KEY, name VARCHAR(20), manager_id INT);
INSERT INTO staff VALUES (1,'Mai',NULL),(2,'Nam',1),(3,'Lan',1),(4,'Hoa',2),(5,'Tuan',4);
CREATE TABLE daily_sales (sale_date DATE PRIMARY KEY, amount INT);
INSERT INTO daily_sales VALUES ('2024-03-01',100),('2024-03-02',120),('2024-03-03',90),('2024-03-05',150),('2024-03-06',130);
CREATE TABLE contacts (contact_id INT PRIMARY KEY, full_name VARCHAR(40), email VARCHAR(40), phone VARCHAR(20));
INSERT INTO contacts VALUES (1,'  ann SMITH ','Ann.Smith@Mail.com','090-123-4567'),(2,'Bo Tran','bo.tran@mail.com',NULL),(3,'cy nguyen-le','cy@work.org','091 222 3333');
CREATE TABLE products (product_id INT PRIMARY KEY, name VARCHAR(20), attrs JSONB);
INSERT INTO products VALUES (1,'Pen','{"color": "blue", "price": 1.5}'),(2,'Mug','{"color": "white", "tags": ["kitchen", "gift"]}'),(3,'Cap','{"price": 7}');
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch; CREATE EXTENSION IF NOT EXISTS pg_trgm;
