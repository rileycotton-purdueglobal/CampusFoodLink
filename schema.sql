-- Enable pgcrypto so gen_random_uuid() works
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Campus
CREATE TABLE IF NOT EXISTS Campus (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    Name VARCHAR(100) NOT NULL,
    MainPhone VARCHAR(20),
    PrimaryEmail VARCHAR(100),
    Active BOOLEAN NOT NULL DEFAULT TRUE,
    CafeteriaHourStart TIME,
    CafeteriaHourEnd TIME,
    MapImageURL TEXT,
    LastUpdated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Booths
CREATE TABLE IF NOT EXISTS Booths (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    CampusID UUID NOT NULL REFERENCES Campus(ID) ON DELETE CASCADE,
    BoothNumber VARCHAR(10) NOT NULL,
    MapXCoord INTEGER,
    MapYCoord INTEGER,
    Width INTEGER,
    Height INTEGER,
    LocationDescription VARCHAR(100),
    Active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 3. Roles
CREATE TABLE IF NOT EXISTS Roles (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    RoleType VARCHAR(30) NOT NULL UNIQUE
);

-- 4. Vendors
CREATE TABLE IF NOT EXISTS Vendors (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    CampusID UUID NOT NULL REFERENCES Campus(ID) ON DELETE CASCADE,
    BusinessName VARCHAR(100) NOT NULL,
    BoothID UUID UNIQUE REFERENCES Booths(ID) ON DELETE SET NULL,
    Phone VARCHAR(20),
    EmailAddress VARCHAR(100),
    HourStart TIME,
    HourEnd TIME,
    EstimatedWaitMinutes INTEGER DEFAULT 0,
    Active BOOLEAN NOT NULL DEFAULT TRUE,
    LastUpdated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Users
CREATE TABLE IF NOT EXISTS Users (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    PrimaryEmailAddress VARCHAR(100) NOT NULL UNIQUE,
    StudentEmailAddress VARCHAR(100) UNIQUE,
    CampusID UUID NOT NULL REFERENCES Campus(ID) ON DELETE RESTRICT,
    VendorID UUID REFERENCES Vendors(ID) ON DELETE SET NULL,
    Active BOOLEAN NOT NULL DEFAULT TRUE,
    FirstName VARCHAR(30) NOT NULL,
    LastName VARCHAR(30) NOT NULL,
    MobilePhone VARCHAR(20),
    PasswordHash TEXT NOT NULL,
    MFAEnabled BOOLEAN NOT NULL DEFAULT FALSE,
    ContactPreference VARCHAR(20) DEFAULT 'Email',
    LastUpdated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. UserRoles
CREATE TABLE IF NOT EXISTS UserRoles (
    UserID UUID NOT NULL REFERENCES Users(ID) ON DELETE CASCADE,
    RoleID UUID NOT NULL REFERENCES Roles(ID) ON DELETE CASCADE,
    PRIMARY KEY (UserID, RoleID)
);

-- 7. MealBalances
CREATE TABLE IF NOT EXISTS MealBalances (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    StudentID UUID NOT NULL UNIQUE REFERENCES Users(ID) ON DELETE CASCADE,
    CurrentBalance NUMERIC(10, 2) NOT NULL DEFAULT 1000.00,
    LastUpdated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. MenuCategories
CREATE TABLE IF NOT EXISTS MenuCategories (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    CategoryName VARCHAR(100) NOT NULL UNIQUE
);

-- 9. MenuCuisineType
CREATE TABLE IF NOT EXISTS MenuCuisineType (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    CuisineType VARCHAR(100) NOT NULL UNIQUE
);

-- 10. VendorMenuCategories
CREATE TABLE IF NOT EXISTS VendorMenuCategories (
    VendorID UUID NOT NULL REFERENCES Vendors(ID) ON DELETE CASCADE,
    FoodCategoryID UUID NOT NULL REFERENCES MenuCategories(ID) ON DELETE CASCADE,
    CuisineCategoryID UUID NOT NULL REFERENCES MenuCuisineType(ID) ON DELETE CASCADE,
    PRIMARY KEY (VendorID, FoodCategoryID, CuisineCategoryID)
);

-- 11. MenuItems
CREATE TABLE IF NOT EXISTS MenuItems (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    VendorID UUID NOT NULL REFERENCES Vendors(ID) ON DELETE CASCADE,
    MenuCategoryID UUID NOT NULL REFERENCES MenuCategories(ID) ON DELETE RESTRICT,
    ItemName VARCHAR(100) NOT NULL,
    Price NUMERIC(10, 2) NOT NULL,
    IsAvailable BOOLEAN NOT NULL DEFAULT TRUE
);

-- 12. Orders
CREATE TABLE IF NOT EXISTS Orders (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    UserID UUID NOT NULL REFERENCES Users(ID) ON DELETE RESTRICT,
    VendorID UUID NOT NULL REFERENCES Vendors(ID) ON DELETE RESTRICT,
    Status VARCHAR(30) NOT NULL DEFAULT 'Draft',
    TotalAmount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    LastUpdated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. OrderItems
CREATE TABLE IF NOT EXISTS OrderItems (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    OrderID UUID NOT NULL REFERENCES Orders(ID) ON DELETE CASCADE,
    ItemID UUID NOT NULL REFERENCES MenuItems(ID) ON DELETE RESTRICT,
    Quantity INTEGER NOT NULL CHECK (Quantity > 0),
    UnitPrice NUMERIC(10, 2) NOT NULL
);

-- 14. OrderStatusHistory
CREATE TABLE IF NOT EXISTS OrderStatusHistory (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    OrderID UUID NOT NULL REFERENCES Orders(ID) ON DELETE CASCADE,
    StatusLabel VARCHAR(30) NOT NULL,
    ChangedByUserID UUID NOT NULL REFERENCES Users(ID) ON DELETE RESTRICT,
    Timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. TransactionHistory
CREATE TABLE IF NOT EXISTS TransactionHistory (
    ID UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    OrderID UUID REFERENCES Orders(ID) ON DELETE SET NULL,
    StudentID UUID NOT NULL REFERENCES Users(ID) ON DELETE CASCADE,
    Amount NUMERIC(10, 2) NOT NULL,
    TransactionType VARCHAR(30) NOT NULL,
    Timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Seed Roles
INSERT INTO Roles (
    ID,
    RoleType
)
VALUES
    ('00000000-0000-0000-0000-000000000003', 'Student'),
    ('00000000-0000-0000-0000-000000000021', 'Vendor'),
    ('00000000-0000-0000-0000-000000000022', 'Administrator')
ON CONFLICT (RoleType) DO NOTHING;

-- 17. Seed Default Campus
INSERT INTO Campus (
    ID,
    Name,
    MainPhone,
    PrimaryEmail,
    Active,
    CafeteriaHourStart,
    CafeteriaHourEnd,
    MapImageURL
)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Campus University',
    '512-444-5555',
    'student@campus.edu',
    TRUE,
    '07:00',
    '19:00',
    '/maps/campus.svg'
)
ON CONFLICT (ID) DO NOTHING;
