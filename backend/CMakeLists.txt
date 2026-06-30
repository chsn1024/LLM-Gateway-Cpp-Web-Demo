cmake_minimum_required(VERSION 3.20)
project(LLMGatewayCppBackend LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)

FetchContent_Declare(
  asio
  URL https://github.com/chriskohlhoff/asio/archive/refs/tags/asio-1-30-2.zip
)
FetchContent_MakeAvailable(asio)
set(ASIO_INCLUDE_DIR "${asio_SOURCE_DIR}/asio/include" CACHE PATH "ASIO include directory" FORCE)

FetchContent_Declare(
  Crow
  GIT_REPOSITORY https://github.com/CrowCpp/Crow.git
  GIT_TAG v1.2.1
)
FetchContent_MakeAvailable(Crow)

add_executable(gateway_cpp_backend
  src/main.cpp
  third_party/sqlite/sqlite3.c
)

target_include_directories(gateway_cpp_backend PRIVATE
  include
  third_party/sqlite
)

target_link_libraries(gateway_cpp_backend PRIVATE
  Crow::Crow
  ws2_32
  mswsock
)

target_link_options(gateway_cpp_backend PRIVATE -static-libgcc -static-libstdc++ -static)
