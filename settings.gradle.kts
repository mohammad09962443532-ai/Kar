pluginManagement {
    repositories {
        maven { url = uri("https://maven.aliyun.com/repository/google") }
        google()
        gradlePluginPortal()
        mavenCentral()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        maven {
            url = uri("https://maven.aliyun.com/repository/google")
        }
        google()
        maven {
            url = uri("https://maven-central-eu.storage-download.googleapis.com/maven2/")
        }
        mavenCentral()
    }
}

rootProject.name = "APK-EXTRACTOR-PRO"
include(":app")
